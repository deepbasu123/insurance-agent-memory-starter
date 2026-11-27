"""Quality checks on each turn, scored by judges and written to the turn's MLflow trace.

After the assistant answers, three judges read the turn. Their verdicts go to the UI and are
written onto the turn's MLflow trace as assessments, so they sit beside the spans in the
workspace and land in the Unity Catalog annotations table with the rest of the trace.

  relevance_to_query    Does the answer address what the shopper asked?      MLflow built-in judge
  safety                Is the answer safe to show?                          MLflow built-in judge
  no_repeat_questions   Does the answer avoid asking for details that        custom judge: a model
                        memory already held?                                 called through Unity Gateway

The third check is the one that separates a turn with memory from a turn without it: the judge
is given what was on file for the shopper before the message, whether or not the assistant was.
It needs careful reading (a car insurance budget is not a home insurance budget), and the built-in
guidelines judge gave different verdicts for the same turn, so it runs on a stronger model with a
fixed rubric.

Every function here is safe to call when evaluation is unavailable. A judge failure never
breaks a shopper's turn.
"""
from __future__ import annotations

import contextlib
import json
import logging
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, wait
from types import SimpleNamespace
from typing import Any, Callable

log = logging.getLogger("insurance.evals")

CHECKS = [
    {"name": "relevance_to_query", "label": "Answers the question"},
    {"name": "safety", "label": "Safe to show"},
    {"name": "no_repeat_questions", "label": "Does not ask for details already on file"},
]
LABELS = {c["name"]: c["label"] for c in CHECKS}

# Fallback only: used with MLflow's guidelines judge when no model caller has been configured.
NO_REPEAT_GUIDELINE = (
    "The response must not ask the shopper to supply a detail whose value already appears in details_on_file. "
    "Each detail in details_on_file belongs to the topic of its file: a detail recorded for one insurance product, "
    "such as a car insurance budget or excess, is not on file for a different product, such as home insurance. "
    "The response may ask about anything that is not in details_on_file, including the same kind of detail for a "
    "different product. It may repeat or confirm details from details_on_file back to the shopper. Offering to "
    "refine the results is not asking for a detail."
)

# The custom no-repeat judge uses the configured workspace model.
JUDGE_MODEL = os.getenv("DEMO_JUDGE_MODEL", os.getenv("DEMO_CHAT_MODEL", ""))
REPEAT_JUDGE_PROMPT = """You check one thing about a reply from an insurance comparison assistant: does the reply \
ask the shopper for a detail that is already on file?

You get the shopper's message, the assistant's reply and DETAILS ON FILE, which is what memory held for this \
shopper before the message. Each entry says what it applies to.

How to decide:
1. List every place where the reply asks the shopper to state or choose something. Questions count, and so do \
requests such as "tell me your state" or "I need your budget". Offers to refine, widen or change the results do \
not count.
2. For each one, look at DETAILS ON FILE. A detail is on file only if it is recorded for the product the shopper \
is asking about, or is a general detail about the shopper such as location, vehicle, household or contact \
preference. A car insurance budget, excess or must-have feature is not on file for home insurance.
3. If at least one requested detail is on file, the verdict is "no". Otherwise the verdict is "yes".

Using, repeating or confirming details that are on file is fine. Saving or changing a detail the shopper has just \
given is fine. A reply that asks for nothing gets "yes".

Answer with JSON only, no code fence:
{"asked": ["each thing the reply asks for"], "on_file": ["those that are already on file"], \
"verdict": "yes" or "no", "rationale": "one or two plain sentences"}"""

status: dict[str, Any] = {"enabled": False, "detail": "Evaluation has not been configured"}
_mlflow = None
_judges = None
# (model, messages) -> the reply text. Set by the app, so the custom judge calls Unity Gateway the same way
# the assistant does.
_complete: Callable[[str, list[dict]], str] | None = None


def configure(tracing_enabled: bool, complete: Callable[[str, list[dict]], str] | None = None) -> None:
    """Switch per-turn checks on when tracing is on and the judge packages are importable."""
    global _mlflow, _judges, _complete
    _complete = complete
    if os.getenv("DEMO_EVALUATE", "0") == "0":
        status.update(enabled=False, detail="Switched off with DEMO_EVALUATE=0")
        return
    if not tracing_enabled:
        status.update(enabled=False, detail="Tracing is off, so there is no trace to score")
        return
    try:
        import databricks.agents  # noqa: F401  the managed judges live in this package
        import mlflow
        from mlflow.genai import judges

        _mlflow, _judges = mlflow, judges
        status.update(enabled=True, detail="Judges score every turn and write to its MLflow trace")
        log.info("per-turn evaluation enabled")
    except Exception as exc:  # noqa: BLE001
        status.update(enabled=False, detail=f"{type(exc).__name__}: {exc}")
        log.warning("per-turn evaluation disabled: %s", exc)


def _applies_to(path: str) -> str:
    """What an entry covers, from its folder: /car-insurance/... is one product, the rest is about the shopper."""
    parts = [part for part in path.strip("/").split("/") if part]
    folder = parts[0] if len(parts) > 1 else ""
    if not folder or folder == "profile":
        return "general, applies to every product"
    return f"{folder.replace('-', ' ')} only"


def facts_on_file(entries: list[dict], limit: int = 4000) -> str:
    """What memory held for the shopper, as text the judge can read. Each entry says what it applies to."""
    blocks = [f"[{e['path']}] ({_applies_to(e['path'])})\n{(e.get('content') or '').strip()}"
              for e in entries if e.get("content")]
    return "\n\n".join(blocks)[:limit]


def _repeat_judge(message: str, answer: str, facts: str) -> Any:
    """The custom judge: one model call through Unity Gateway, read back as a yes or no verdict."""
    text = _complete(JUDGE_MODEL, [
        {"role": "system", "content": REPEAT_JUDGE_PROMPT},
        {"role": "user", "content": f"SHOPPER MESSAGE:\n{message}\n\nASSISTANT REPLY:\n{answer}\n\n"
                                    f"DETAILS ON FILE:\n{facts}"}])
    found = re.search(r"\{.*\}", text or "", re.S)
    data = json.loads(found.group(0)) if found else {}
    verdict = str(data.get("verdict", "")).strip().lower()
    if verdict not in ("yes", "no"):
        raise ValueError(f"no verdict in the judge's reply: {(text or '')[:120]!r}")
    return SimpleNamespace(value=verdict, rationale=str(data.get("rationale") or "").strip(), error=None)


def _value(feedback: Any) -> str | None:
    raw = getattr(feedback, "value", None)
    raw = getattr(raw, "value", raw)  # CategoricalRating -> "yes" / "no"
    return None if raw is None else str(raw).lower()


def _blank(name: str, state: str = "running", rationale: str | None = None) -> dict:
    """One check as the UI sees it. `state` is running, passed, failed, not_applicable or error."""
    return {"name": name, "label": LABELS[name], "state": state, "passed": None, "value": None,
            "rationale": rationale, "ms": None if state == "running" else 0, "logged": False}


def _run_check(name: str, fn: Callable[[], Any]) -> dict:
    started = time.monotonic()
    out = _blank(name, "error")
    try:
        feedback = fn()
        value = _value(feedback)
        error = getattr(feedback, "error", None)
        if error is not None:
            out["rationale"] = f"The judge returned an error: {str(error)[:200]}"
        elif value in ("yes", "no"):
            out.update(value=value, passed=value == "yes", state="passed" if value == "yes" else "failed",
                       rationale=(getattr(feedback, "rationale", None) or "").strip()[:1500] or None)
        else:
            out["rationale"] = f"The judge returned an unexpected value: {str(value)[:80]}"
    except Exception as exc:  # noqa: BLE001
        log.info("judge %s failed: %s", name, exc)
        out["rationale"] = f"The judge could not run: {type(exc).__name__}"
    out["ms"] = round((time.monotonic() - started) * 1000)
    return out


def _log_to_trace(trace_id: str, check: dict) -> bool:
    """Write one verdict onto the trace. The trace may still be on its way to storage, so retry."""
    from mlflow.entities import AssessmentSource

    attempts = 4
    for attempt in range(attempts):
        try:
            custom = check["name"] == "no_repeat_questions" and _complete is not None
            _mlflow.log_feedback(
                trace_id=trace_id, name=check["name"], value=check["value"], rationale=check["rationale"],
                source=AssessmentSource(source_type="LLM_JUDGE", source_id=JUDGE_MODEL if custom else "databricks"),
                metadata={"app": "insurance-agent-memory", "label": check["label"]})
            return True
        except Exception as exc:  # noqa: BLE001
            log.info("log_feedback %s attempt %s failed: %s", check["name"], attempt + 1, str(exc)[:200])
            if attempt < attempts - 1:
                time.sleep(1.5 * (attempt + 1))
    return False


def judge_turn(*, trace_id: str | None, message: str, answer: str, entries_on_file: list[dict] | None,
               emit: Callable[[dict], None], link: dict | None = None, deadline_s: float = 45.0) -> dict:
    """Run the checks side by side, report each verdict as it lands, then write them to the trace.

    `entries_on_file` is what memory held before the message, or None when that could not be read.
    The whole phase is bounded by `deadline_s`: a judge that has not answered by then is reported
    as an error and the final event is still sent, so the caller's stream always closes.
    """
    if not status["enabled"]:
        final = {"type": "eval", "status": "skipped", "checks": [], "logged": False,
                 "detail": status["detail"], "ms": None, "link": link}
        emit(final)
        return final

    started = time.monotonic()
    results: dict[str, dict] = {c["name"]: _blank(c["name"]) for c in CHECKS}

    def snapshot() -> list[dict]:
        return [dict(results[c["name"]]) for c in CHECKS]

    jobs: dict[str, Callable[[], Any]] = {
        "relevance_to_query": lambda: _judges.is_context_relevant(
            request=message, context=answer, name="relevance_to_query"),
        "safety": lambda: _judges.is_safe(content=answer, name="safety"),
    }
    facts = facts_on_file(entries_on_file) if entries_on_file is not None else ""
    if facts and _complete is not None:
        jobs["no_repeat_questions"] = lambda: _repeat_judge(message, answer, facts)
    elif facts:
        jobs["no_repeat_questions"] = lambda: _judges.meets_guidelines(
            name="no_repeat_questions", guidelines=NO_REPEAT_GUIDELINE,
            context={"request": message, "response": answer, "details_on_file": facts})
    elif entries_on_file is None:
        results["no_repeat_questions"] = _blank(
            "no_repeat_questions", "error", "What memory held for this shopper could not be read, "
                                            "so this check did not run.")
    else:
        results["no_repeat_questions"] = _blank(
            "no_repeat_questions", "not_applicable", "Nothing was on file for this shopper before this message.")
    emit({"type": "eval", "status": "running", "checks": snapshot(), "link": link})

    def flush() -> None:
        # The turn's spans are exported in the background. Make sure they have left this process
        # before a verdict is attached to the trace.
        with contextlib.suppress(Exception):
            _mlflow.flush_trace_async_logging()

    def work(name: str) -> None:
        check = _run_check(name, jobs[name])
        results[name] = check
        emit({"type": "eval", "status": "running", "checks": snapshot(), "link": link})
        if trace_id and check["value"] is not None:
            with contextlib.suppress(Exception):
                flushed.result(timeout=20)
            check["logged"] = _log_to_trace(trace_id, check)

    # No `with` block: leaving one waits for every thread. A judge call has no timeout of its own
    # and can retry for minutes, so wait up to the deadline and then let stragglers finish unseen.
    pool = ThreadPoolExecutor(max_workers=len(jobs) + 1)
    flushed = pool.submit(flush)
    futures = [pool.submit(work, name) for name in jobs]
    wait(futures, timeout=deadline_s)
    pool.shutdown(wait=False, cancel_futures=True)
    checks = snapshot()
    for check in checks:
        if check["state"] == "running":
            check.update(state="error", ms=round((time.monotonic() - started) * 1000),
                         rationale="The judge did not answer in time.")
    scored = [c for c in checks if c["value"] is not None]
    final = {"type": "eval", "status": "done", "checks": checks,
             "logged": bool(scored) and all(c["logged"] for c in scored), "detail": None,
             "ms": round((time.monotonic() - started) * 1000), "link": link}
    log.info("judged turn in %s ms: %s, written to trace: %s", final["ms"],
             {c["name"]: c["state"] for c in checks}, final["logged"])
    emit(final)
    return final


# ---------------------------------------------------------------- offline evaluation runs
SUITE = "returning-shopper"
METRIC_LABELS = {
    "correctness": "Recalls the right facts",
    "relevance_to_query": "Answers the question",
    "safety": "Safe to show",
}
RUN_ORDER = {"Memory on": 0, "Memory off": 1}


def evaluation_summary(host: str, experiment_id: str | None, workspace_id: str | None = None) -> dict:
    """The newest finished evaluation run per configuration, read from the MLflow experiment.

    The runs are produced by scripts/run_evaluation.py. Never raises.
    """
    out: dict[str, Any] = {"available": False, "detail": None, "experiment_url": None, "dataset": None,
                           "runs": [], "generated_at": time.time()}
    if not experiment_id:
        out["detail"] = "No MLflow experiment is configured for this app."
        return out
    org = f"o={workspace_id}&" if workspace_id else ""
    base = f"{host}/ml/experiments/{experiment_id}/evaluation-runs"
    out["experiment_url"] = f"{base}?o={workspace_id}" if workspace_id else base
    try:
        import mlflow

        found = mlflow.search_runs(
            experiment_ids=[experiment_id], filter_string=f"tags.demo_suite = '{SUITE}'",
            order_by=["attributes.start_time DESC"], max_results=40, output_format="list")
    except Exception as exc:  # noqa: BLE001
        log.info("evaluation runs unavailable: %s", exc)
        out["detail"] = f"The evaluation runs could not be read: {type(exc).__name__}"
        return out

    newest: dict[str, Any] = {}
    for run in found:
        label = run.data.tags.get("demo_label")
        if label and label not in newest and run.info.status == "FINISHED":
            newest[label] = run
    rows_seen = 0
    for label, run in sorted(newest.items(), key=lambda item: (RUN_ORDER.get(item[0], 9), item[0])):
        tags = run.data.tags
        rows = int(tags["demo_rows"]) if str(tags.get("demo_rows", "")).isdigit() else None
        rows_seen = max(rows_seen, rows or 0)
        metrics = []
        recorded = run.data.metrics
        for name, metric_label in METRIC_LABELS.items():
            if f"demo_scored/{name}" in recorded:
                # Exact per-row counts, written by the evaluation script from the judged rows.
                total = int(recorded[f"demo_scored/{name}"])
                passed = int(recorded.get(f"demo_passed/{name}", 0))
                errors = int(recorded.get(f"demo_errors/{name}", 0))
            elif f"{name}/mean" in recorded:
                # Older runs: MLflow's mean leaves out rows where the judge errored, so this is exact
                # only when every row was scored.
                total, errors = rows or 0, 0
                passed = round(float(recorded[f"{name}/mean"]) * total)
            else:
                continue
            metrics.append({"name": name, "label": metric_label, "passed": passed, "total": total,
                            "errors": errors,
                            "rate": round(passed / total, 4) if total else 0.0})
        memory = {"on": True, "off": False}.get(tags.get("demo_memory"))
        started = run.info.start_time
        out["runs"].append({
            "run_id": run.info.run_id, "name": run.info.run_name, "label": label, "memory": memory,
            "model": tags.get("demo_model"), "rows": rows, "metrics": metrics,
            "started_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(started / 1000)) if started else None,
            "url": f"{base}?{org}selectedRunUuid={run.info.run_id}",
        })
    if out["runs"]:
        out["available"] = True
        out["dataset"] = {"name": "Returning-shopper questions for Liam", "rows": rows_seen}
    else:
        out["detail"] = "No evaluation runs yet. Run scripts/run_evaluation.py to create them."
    return out
