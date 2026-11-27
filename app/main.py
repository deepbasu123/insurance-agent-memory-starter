"""Insurance Memory x Databricks: agent memory demo. FastAPI backend.

Serves the React frontend and a small JSON/SSE API. All memory operations go to
the managed Agent Memory, Agent Sessions and memory pipeline services.
"""
from __future__ import annotations

import json
import logging
import os
import pathlib
import queue
import re
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Iterator

from databricks.sdk import WorkspaceClient
from databricks.sdk.config import Config
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

import evals
import tracing
from agent import Agent, text_of
from catalogue import Catalogue
from config import MODEL_CHOICES, PERSONAS, Settings, persona as persona_by_id
from lakebase import QUERIES, Lakebase
from resources import Inventory
from seed import LIAM_HISTORY, SEED_VERSION, session_items
from stores import Stores, diff_entries, iso
from story import GUIDE

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("insurance.main")

STATIC_DIR = pathlib.Path(__file__).parent / "static"
MODEL_IDS = {m["id"] for m in MODEL_CHOICES}


class Runtime:
    def __init__(self) -> None:
        self.settings = Settings()
        cfg = Config(profile=self.settings.profile, http_timeout_seconds=150, retry_timeout_seconds=90) \
            if self.settings.profile else Config(http_timeout_seconds=150, retry_timeout_seconds=90)
        self.w = WorkspaceClient(config=cfg)
        self.stores = Stores(self.w, self.settings)
        self.catalogue = Catalogue(self.w, self.settings)
        self.lakebase = Lakebase(self.w, self.settings)
        self.agent = Agent(self.w, self.stores, self.catalogue)
        self.inventory = Inventory(self.w, self.settings, self.stores, self.catalogue, self.lakebase)
        self.agent.link_for = self.inventory.link  # every step of a turn links to its place in the workspace
        self.evaluation_cache: dict[str, Any] = {"at": 0.0, "payload": None}
        self.seed: dict[str, Any] = {"status": "pending", "detail": "Waiting for the stores"}
        self.dream: dict[str, Any] = {"run": None, "before": None, "diff": None, "watching": False}
        self.dream_lock = threading.Lock()
        self.setup_lock = threading.Lock()
        self.last_setup_attempt = 0.0
        self.started_at = time.time()
        self.boot_done = False
        self.selftest_results: dict[str, dict] = {}
        # persona id -> {path: "created" | "updated"} from the last dreaming run this instance watched
        self.pipeline_touched: dict[str, dict[str, str]] = {}
        # persona id -> {path: entry id} for the same entries. An entry that was deleted and written again has a
        # new id, so it no longer counts as touched by that run.
        self.pipeline_touched_ids: dict[str, dict[str, str | None]] = {}

    def judge_complete(self, model: str, messages: list[dict]) -> str:
        """One plain model call through Unity Gateway, for the custom quality judge."""
        reply = self.agent.call_model(model, messages, [])
        return text_of(reply["choices"][0]["message"].get("content"))

    # ---------------------------------------------------------------- startup
    def retry_setup(self) -> None:
        """Run startup again if the first attempt failed (for example a brief API outage)."""
        with self.setup_lock:
            if self.stores.ready or not self.boot_done or time.time() - self.last_setup_attempt < 20:
                return
            self.last_setup_attempt = time.time()
            self.boot_done = False
        threading.Thread(target=self.boot, daemon=True).start()

    def boot(self) -> None:
        self.last_setup_attempt = time.time()
        try:
            tracing.configure()
            evals.configure(bool(tracing.status.get("enabled")), complete=self.judge_complete)
            self.stores.ensure()
            if self.stores.ready:
                self.lakebase.configure(self.stores.memory)
            self.catalogue.load_in_background()  # may wait for a cold warehouse; searches use the bundled copy
            if self.stores.ready:
                try:
                    payload = self.inventory.build(self.settings.chat_model, force=True)  # warm the Architecture page
                    tracing.set_workspace(payload.get("workspace_id"))
                except Exception as exc:  # noqa: BLE001
                    log.info("inventory warm-up failed: %s", exc)
                self.ensure_seed()
                mode = os.getenv("DEMO_SELFTEST", "")
                if mode in ("1", "story"):
                    self.selftest()
                if mode == "story":
                    self.selftest_story()
        except Exception:  # noqa: BLE001
            log.exception("boot failed")
        finally:
            self.boot_done = True

    # --------------------------------------------------------------- selftest
    def selftest(self) -> None:
        """Exercise every dependency as the running identity and log the outcome."""
        results: dict[str, dict] = {}

        def check(name: str, fn) -> None:
            started = time.monotonic()
            try:
                results[name] = {"ok": True, "detail": fn()}
            except Exception as exc:  # noqa: BLE001
                results[name] = {"ok": False, "detail": f"{type(exc).__name__}: {str(exc)[:400]}"}
            results[name]["ms"] = round((time.monotonic() - started) * 1000)
            log.info("SELFTEST %s %s", name, json.dumps(results[name], default=str)[:1800])

        def gateway() -> str:
            response = self.agent.call_model(self.settings.chat_model,
                                             [{"role": "user", "content": "Reply with the single word OK."}], [])
            return str(response["choices"][0]["message"].get("content"))[:80]

        def turn() -> dict:
            actor = "insurance-selftest"
            events: list[dict] = []
            session = self.stores.create_session(actor, f"insurance-selftest-{uuid.uuid4().hex[:10]}",
                                                 {"title": "Self test", "kind": "selftest"})
            message = ("I live in Hobart, Tasmania and I want comprehensive car insurance with a $500 excess. "
                       "Please remember that and show me options.")
            try:
                result = self.agent.run_turn(
                    actor=actor, shopper_name="Test Shopper", session=session, use_memory=True,
                    model=self.settings.chat_model, emit=events.append, message=message)
                saved = [e["path"] for e in events if e["type"] == "memory"]
                stored_entries = self.stores.list_entries(actor)
                verdict = evals.judge_turn(trace_id=result.get("trace_id"), message=message,
                                           answer=result["answer"], entries_on_file=stored_entries,
                                           emit=lambda event: None)
                return {"metrics": result["metrics"], "saved_events": saved,
                        "stored_paths": [e["path"] for e in stored_entries],
                        "products": (result["products"] or {}).get("match_count"),
                        "links": sorted({e["link"]["kind"] for e in events if e.get("link")}),
                        "judges": {"status": verdict["status"], "logged_to_trace": verdict.get("logged"),
                                   "detail": verdict.get("detail"), "ms": verdict.get("ms"),
                                   "checks": {c["name"]: c.get("value") for c in verdict["checks"]}},
                        "trace_url": result.get("trace_url"), "answer": result["answer"][:160]}
            finally:
                self.stores.forget_actor(actor)

        def job() -> dict | None:
            runs = self.stores.list_runs(limit=1)
            return self.stores.job_run(runs[0]["run_id"]) if runs else None

        def proxy() -> dict:
            """Call this app through its public URL as the app identity: is the frontend served,
            and do server-sent events arrive one by one rather than all at the end?"""
            import requests

            base = (os.getenv("DATABRICKS_APP_URL") or "").rstrip("/")
            if not base:
                return {"skipped": "DATABRICKS_APP_URL is not set"}
            headers = dict(self.w.config.authenticate())
            started = time.monotonic()
            arrivals: list[float] = []
            with requests.get(f"{base}/api/stream-check", headers=headers, stream=True, timeout=40,
                              allow_redirects=False) as response:
                status = response.status_code
                content_type = response.headers.get("content-type")
                if status == 200:
                    for line in response.iter_lines():
                        if line.startswith(b"data:"):
                            arrivals.append(round(time.monotonic() - started, 2))
            root = requests.get(f"{base}/", headers=headers, timeout=30, allow_redirects=False)
            health = requests.get(f"{base}/api/health", headers=headers, timeout=30, allow_redirects=False)
            return {"stream_status": status, "content_type": content_type, "event_arrival_s": arrivals,
                    "streamed_incrementally": len(arrivals) == 5 and arrivals[-1] - arrivals[0] > 1.0,
                    "root_status": root.status_code,
                    "root_is_built_frontend": "<div id=\"root\"" in root.text or "<div id=root" in root.text,
                    "health_status": health.status_code}

        check("gateway", gateway)
        check("catalogue", lambda: {"source": self.catalogue.source, "rows": len(self.catalogue.rows),
                                    "error": self.catalogue.error})
        check("lakebase_counts", self.lakebase.counts)
        check("lakebase_query", lambda: {k: v for k, v in self.lakebase.run("memory_indexes").items()
                                         if k in ("rows", "error", "ms", "database")})
        check("agent_turn", turn)
        check("pipeline_runs", lambda: self.stores.list_runs(limit=2))
        check("job_run", job)
        check("tracing", lambda: dict(tracing.status))
        check("through_app_proxy", proxy)
        self.selftest_results = results
        log.info("SELFTEST summary %s", json.dumps({k: v["ok"] for k, v in results.items()}))

    def selftest_story(self) -> None:
        """Run the three-chat story under the app identity using an isolated shopper."""
        # A stand-in for Maya with her own partition, so a presenter's data is never touched.
        maya = dict(persona_by_id("maya"), id="storytest", actor_id="insurance-shopper-storytest")
        actor = maya["actor_id"]
        prompts = {step["id"]: step["prompt"] for step in GUIDE}

        def note(label: str, payload) -> None:
            log.info("STORYTEST %s %s", label, json.dumps(payload, default=str)[:2400])

        def turn(step_id: str, session=None):
            message = prompts[step_id]
            session = session or new_session(maya, message)
            result = self.agent.run_turn(actor=actor, shopper_name=maya["name"], session=session,
                                         message=message, use_memory=True, model=self.settings.chat_model,
                                         emit=lambda event: None)
            note(step_id, {"metrics": result["metrics"],
                           "products": (result["products"] or {}).get("match_count"),
                           "answer": result["answer"][:300], "trace_url": result.get("trace_url")})
            return session

        def entries() -> list[dict]:
            return [{"path": e["path"], "source": e["source_type"][-7:], "content": e["content"][:400]}
                    for e in self.stores.list_entries(actor)]

        try:
            # Wait for any seed run to finish so the pipeline is free.
            for _ in range(60):
                if self.seed.get("status") in ("ready", "error", "needs_pipeline", "cleared"):
                    break
                time.sleep(10)
            self.stores.forget_actor(actor)
            turn("first-visit")
            note("memory_after_first_visit", entries())
            turn("return")
            note("memory_after_coffee", entries())
            turn("second-product")
            note("memory_after_home_visit", entries())
        except Exception as exc:  # noqa: BLE001
            log.exception("STORYTEST failed")
            note("error", f"{type(exc).__name__}: {exc}")
        finally:
            try:
                note("cleanup", self.stores.forget_actor(actor))
            except Exception as exc:  # noqa: BLE001
                note("cleanup_error", str(exc))

    # ------------------------------------------------------------------- seed
    def ensure_seed(self, force: bool = False) -> None:
        """Make sure Liam's conversation history is in the session store and has been distilled."""
        liam = persona_by_id("liam")["actor_id"]
        try:
            sessions = self.stores.list_sessions(liam)
            stale = [s for s in sessions if s["kind"] == "seeded" and s.get("seed_version") != SEED_VERSION]
            if (stale or force) and self.settings.is_app:
                # The pipeline keeps a checkpoint per shopper and only reads conversations newer than
                # it, so a rebuild needs the history written again, not just the memory removed.
                self.seed = {"status": "seeding", "detail": "Writing the seeded history again"}
                self.stores.forget_actor(liam)
                sessions = []
            existing = {s["session_id"] for s in sessions}
            missing = [c for c in LIAM_HISTORY if c["id"] not in existing]
            if missing:
                self.seed = {"status": "seeding", "detail": f"Writing {len(missing)} past conversations"}
                for conversation in missing:
                    session = self.stores.create_session(liam, conversation["id"], {
                        "title": conversation["title"], "kind": "seeded",
                        "simulated_date": conversation["simulated_date"], "seed_version": SEED_VERSION})
                    self.stores.append(session, session_items(conversation))
                    time.sleep(0.4)  # keep the conversations in story order
            entries = self.stores.list_entries(liam)
            if entries and not missing and not force:
                self.seed = {"status": "ready", "detail": f"{len(entries)} memory entries distilled from "
                                                          f"{len(LIAM_HISTORY)} conversations"}
                return
            if not self.stores.pipeline or not self.settings.is_app:
                self.seed = {"status": "needs_pipeline",
                             "detail": "History is seeded. The app identity runs the pipeline to distil it."}
                return
            self.seed = {"status": "waiting", "detail": "History seeded. The pipeline starts once the items "
                                                        "are about a minute old."}
            threading.Thread(target=self._auto_dream, daemon=True).start()
        except Exception as exc:  # noqa: BLE001
            log.exception("seeding failed")
            self.seed = {"status": "error", "detail": f"{type(exc).__name__}: {exc}"}

    def _auto_dream(self) -> None:
        time.sleep(80)
        for attempt in range(3):
            try:
                self.start_dream(trigger="seed")
                return
            except Exception as exc:  # noqa: BLE001
                log.warning("auto dream attempt %s failed: %s", attempt + 1, exc)
                self.seed = {"status": "waiting", "detail": f"Pipeline start failed, retrying: {exc}"}
                time.sleep(45)
        self.seed = {"status": "error", "detail": "The pipeline could not be started for the seeded history."}

    # ------------------------------------------------------------------ dream
    def start_dream(self, trigger: str = "manual") -> dict:
        with self.dream_lock:
            current = self.dream.get("run")
            if current and current.get("state") == "RUNNING":
                raise HTTPException(409, "A dreaming run is already in progress.")
            before = self.stores.snapshot()
            run = self.stores.start_run()
            run.setdefault("state", "RUNNING")
            run["trigger"] = trigger
            run["started_at"] = time.time()
            self.dream = {"run": run, "before": before, "diff": None, "watching": True}
            if trigger == "seed":
                self.seed = {"status": "dreaming", "detail": "The pipeline is distilling the seeded history"}
        threading.Thread(target=self._watch_dream, args=(run["name"], trigger), daemon=True).start()
        return run

    def _watch_dream(self, run_name: str, trigger: str) -> None:
        deadline = time.time() + 25 * 60
        state = "RUNNING"
        latest: dict = {}
        while time.time() < deadline:
            time.sleep(6)
            try:
                latest = self.stores.get_run(run_name)
                state = latest.get("state", "RUNNING")
            except Exception as exc:  # noqa: BLE001
                log.info("run poll failed: %s", exc)
                continue
            with self.dream_lock:
                if self.dream.get("run", {}).get("name") == run_name:
                    self.dream["run"].update({k: v for k, v in latest.items() if k != "trigger"})
            if state != "RUNNING":
                break
        if state == "RUNNING":
            state = "TIMED_OUT"  # stopped watching; the run itself may still finish
        diff: dict[str, list] | None = None
        try:
            after = self.stores.snapshot()
            before = self.dream.get("before") or {}
            diff = {p["id"]: diff_entries(before.get(p["actor_id"], []), after.get(p["actor_id"], []))
                    for p in PERSONAS}
            for persona_id, changes in diff.items():
                touched = {c["path"]: c["op"] for c in changes if c["op"] in ("created", "updated")}
                if touched:
                    self.pipeline_touched[persona_id] = touched
                    self.pipeline_touched_ids[persona_id] = {
                        c["path"]: (c.get("after") or {}).get("id") for c in changes if c["path"] in touched}
        except Exception:  # noqa: BLE001
            log.exception("dream diff failed")
        finally:
            with self.dream_lock:
                if (self.dream.get("run") or {}).get("name") == run_name:
                    self.dream["diff"] = diff
                    self.dream["watching"] = False
                    self.dream["run"]["finished_at"] = time.time()
                    self.dream["run"]["state"] = state
        if trigger == "seed":
            liam = persona_by_id("liam")["actor_id"]
            try:
                n = len(self.stores.list_entries(liam))
            except Exception:  # noqa: BLE001
                n = 0
            if state == "SUCCEEDED" and n:
                self.seed = {"status": "ready", "detail": f"{n} memory entries distilled from "
                                                          f"{len(LIAM_HISTORY)} conversations"}
            else:
                self.seed = {"status": "error", "detail": f"Seed run ended {state} with {n} entries. "
                                                          f"Start a run from the Dream step to retry."}

    def dream_status(self) -> dict:
        runs: list[dict] = []
        try:
            runs = self.stores.list_runs(limit=6)
        except Exception as exc:  # noqa: BLE001
            log.info("list runs failed: %s", exc)
        with self.dream_lock:
            current = dict(self.dream["run"]) if self.dream.get("run") else None
            diff = self.dream.get("diff")
        target = current or (runs[0] if runs else None)
        job = self.stores.job_run(target["run_id"]) if target and target.get("run_id") else None
        if current:
            current["elapsed_s"] = round((current.get("finished_at") or time.time()) - current["started_at"])
        return {
            "available": bool(self.stores.pipeline) and self.settings.is_app,
            "pipeline": self.stores.pipeline, "current": current, "diff": diff, "runs": runs, "job": job,
            "seed": self.seed,
        }


rt = Runtime()
app = FastAPI(title="Insurance Memory agent memory demo", docs_url=None, redoc_url=None)


@app.on_event("startup")
def _startup() -> None:
    threading.Thread(target=rt.boot, daemon=True).start()


# ------------------------------------------------------------------- helpers
SESSION_ID_RE = re.compile(r"^[A-Za-z0-9_-]{3,80}$")


def valid_session_id(session_id: str) -> str:
    if not SESSION_ID_RE.match(session_id or ""):
        raise HTTPException(404, "Conversation not found for this shopper.")
    return session_id


def viewer(request: Request) -> str:
    email = (request.headers.get("x-forwarded-email") or request.headers.get("x-forwarded-preferred-username")
             or request.headers.get("x-forwarded-user"))
    if email:
        return email
    if rt.settings.profile:
        return rt.settings.local_viewer or "local-developer"
    raise HTTPException(401, "Sign in through the Databricks workspace to use this app.")


def need_ready() -> None:
    if not rt.stores.ready:
        rt.retry_setup()
        detail = rt.stores.setup_error or "The memory stores are still being prepared. Try again in a moment."
        raise HTTPException(503, detail)


def persona_or_404(persona_id: str) -> dict:
    try:
        return persona_by_id(persona_id)
    except KeyError:
        raise HTTPException(400, "Choose one of the demo shoppers.") from None


def pick_model(model: str | None) -> str:
    return model if model in MODEL_IDS else rt.settings.chat_model


def friendly(exc: Exception) -> str:
    text = str(exc).strip() or type(exc).__name__
    if isinstance(exc, HTTPException):
        return str(exc.detail)
    return f"{type(exc).__name__}: {text[:400]}"


def sse_stream(q: "queue.Queue[dict | None]") -> Iterator[str]:
    while True:
        try:
            event = q.get(timeout=12)
        except queue.Empty:
            yield ": keep-alive\n\n"
            continue
        if event is None:
            break
        yield f"data: {json.dumps(event, default=str)}\n\n"


def stream_response(q: "queue.Queue[dict | None]") -> StreamingResponse:
    return StreamingResponse(sse_stream(q), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


def new_session(p: dict, title: str, kind: str = "chat", memory: bool = True):
    session_id = f"insurance-{p['id']}-{uuid.uuid4().hex[:12]}"
    return rt.stores.create_session(p["actor_id"], session_id, {
        "title": title[:90], "kind": kind, "persona": p["id"], "memory": "on" if memory else "off"})


# -------------------------------------------------------------------- models
class ChatRequest(BaseModel):
    persona: str
    message: str = Field(min_length=1, max_length=2000)
    session_id: str | None = None
    memory: bool = True
    model: str | None = None
    evaluate: bool = True


class PersonaRequest(BaseModel):
    persona: str



# ----------------------------------------------------------------- bootstrap
@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok" if rt.stores.ready else ("error" if rt.stores.setup_error else "starting"),
        "stores_ready": rt.stores.ready,
        "setup_error": rt.stores.setup_error,
        "setup_log": rt.stores.setup_log[-12:],
        "catalogue": {"source": rt.catalogue.source, "rows": len(rt.catalogue.rows), "error": rt.catalogue.error},
        "lakebase": {"available": rt.lakebase.available, "error": rt.lakebase.error},
        "tracing": tracing.status,
        "evaluation": evals.status,
        "seed": rt.seed,
        "pipeline": bool(rt.stores.pipeline),
        "mode": "app" if rt.settings.is_app else "local",
        "uptime_s": round(time.time() - rt.started_at),
        "selftest": {k: {"ok": v["ok"], "ms": v["ms"]} for k, v in rt.selftest_results.items()},
    }


@app.get("/api/bootstrap")
def bootstrap(request: Request) -> dict:
    s = rt.settings
    return {
        "viewer": viewer(request),
        "app_name": s.app_name,
        "workspace_host": (rt.w.config.host or "").rstrip("/"),
        "personas": [{k: p[k] for k in ("id", "name", "initials", "tagline", "location", "kind", "actor_id")}
                     for p in PERSONAS],
        "models": MODEL_CHOICES,
        "default_model": s.chat_model,
        "dreamer_model": s.dreamer_model,
        "stores": {"memory": s.memory_store, "sessions": s.session_store},
        "guide": GUIDE,
        "links": rt.inventory.links(s.chat_model),
        "site_default": s.site,
        "evaluation_enabled": bool(evals.status.get("enabled")),
        "sql_queries": ([{"id": k, "title": v["title"], "needs_actor": v["actor"]} for k, v in QUERIES.items()]
                        if os.getenv("DEMO_INSPECT_LAKEBASE", "0") == "1" else []),
        "ready": rt.stores.ready,
        "mode": "app" if s.is_app else "local",
    }


@app.get("/api/state")
def state(persona: str, request: Request) -> dict:
    viewer(request)
    need_ready()
    p = persona_or_404(persona)
    entries = rt.stores.list_entries(p["actor_id"])
    sessions = [s for s in rt.stores.list_sessions(p["actor_id"])
                if s["kind"] not in ("comparison", "selftest", "evaluation")]
    present = {e["path"]: e["id"] for e in entries}
    touched_ids = rt.pipeline_touched_ids.get(p["id"], {})
    touched = {path: op for path, op in rt.pipeline_touched.get(p["id"], {}).items()
               if path in present and touched_ids.get(path) in (None, present[path])}
    return {"persona": p["id"], "entries": entries, "sessions": sessions, "seed": rt.seed,
            "pipeline_touched": touched,
            "fetched_at": iso(datetime.now(timezone.utc))}


@app.get("/api/sessions/{session_id}")
def session_detail(session_id: str, persona: str, request: Request) -> dict:
    viewer(request)
    need_ready()
    p = persona_or_404(persona)
    try:
        session = rt.stores.get_session(p["actor_id"], valid_session_id(session_id))
    except Exception:  # noqa: BLE001
        raise HTTPException(404, "Conversation not found for this shopper.") from None
    return {"session_id": session_id, "metadata": session.metadata, "items": rt.stores.session_items(session)}


# ---------------------------------------------------------------------- chat
@app.post("/api/chat")
def chat(req: ChatRequest, request: Request) -> StreamingResponse:
    viewer(request)
    need_ready()
    p = persona_or_404(req.persona)
    model = pick_model(req.model)
    q: "queue.Queue[dict | None]" = queue.Queue()

    def worker() -> None:
        try:
            if req.session_id:
                try:
                    session = rt.stores.get_session(p["actor_id"], valid_session_id(req.session_id))
                except Exception:  # noqa: BLE001
                    raise HTTPException(404, "Conversation not found for this shopper.") from None
            else:
                session = new_session(p, req.message, memory=req.memory)
            # What memory held before this message. The judges need it even when the assistant runs
            # with memory off, so it is read here, beside the turn, not inside it.
            on_file: dict[str, list[dict] | None] = {"entries": None}  # None until read: unknown

            def read_on_file() -> None:
                try:
                    on_file["entries"] = rt.stores.list_entries(p["actor_id"])
                except Exception as exc:  # noqa: BLE001
                    log.info("could not read entries for the judges: %s", exc)

            reader = threading.Thread(target=read_on_file, daemon=True)
            reader.start()
            result = rt.agent.run_turn(actor=p["actor_id"], shopper_name=p["name"], session=session,
                                       message=req.message, use_memory=req.memory, model=model, emit=q.put)
            if req.evaluate:
                reader.join(timeout=10)
                trace_link = result.get("trace_url")
                evals.judge_turn(
                    trace_id=result.get("trace_id"), message=req.message, answer=result["answer"],
                    entries_on_file=on_file["entries"], emit=q.put,
                    link={"label": "Judge results on this turn's trace", "url": trace_link, "kind": "MLflow"}
                    if trace_link else None)
        except Exception as exc:  # noqa: BLE001
            log.exception("chat turn failed")
            q.put({"type": "error", "message": friendly(exc)})
        finally:
            q.put(None)

    threading.Thread(target=worker, daemon=True).start()
    return stream_response(q)


# -------------------------------------------------------------------- memory
@app.delete("/api/memories/{entry_id}")
def delete_memory(entry_id: str, persona: str, request: Request) -> dict:
    viewer(request)
    need_ready()
    p = persona_or_404(persona)
    deleted = rt.stores.delete_entry_by_id(p["actor_id"], entry_id)
    if not deleted:
        raise HTTPException(404, "That memory entry was not found for this shopper.")
    return {"deleted": deleted}


@app.post("/api/forget")
def forget(req: PersonaRequest, request: Request) -> dict:
    """Remove a shopper's raw conversations and derived memory."""
    viewer(request)
    need_ready()
    p = persona_or_404(req.persona)
    result = rt.stores.forget_actor(p["actor_id"])
    rt.pipeline_touched.pop(p["id"], None)
    rt.pipeline_touched_ids.pop(p["id"], None)
    if p["id"] == "liam":
        rt.seed = {"status": "cleared", "detail": "Liam's history was removed. Restore it to distil it again."}
    return result


@app.post("/api/seed")
def reseed(request: Request) -> dict:
    """Restore Liam's seeded history and start a pipeline run to distil it."""
    viewer(request)
    need_ready()
    threading.Thread(target=rt.ensure_seed, kwargs={"force": True}, daemon=True).start()
    return {"started": True}


@app.get("/api/export")
def export(persona: str, request: Request) -> JSONResponse:
    viewer(request)
    need_ready()
    p = persona_or_404(persona)
    sessions = []
    for s in rt.stores.list_sessions(p["actor_id"]):
        try:
            session = rt.stores.get_session(p["actor_id"], s["session_id"])
            sessions.append({**s, "items": rt.stores.session_items(session)})
        except Exception:  # noqa: BLE001
            sessions.append({**s, "items": None})
    body = {"shopper": p["name"], "actor_id": p["actor_id"], "exported_at": iso(datetime.now(timezone.utc)),
            "memory_entries": rt.stores.list_entries(p["actor_id"]), "conversations": sessions,
            "note": "Synthetic demo data."}
    return JSONResponse(body, headers={
        "Content-Disposition": f'attachment; filename="{p["id"]}-memory-export.json"'})


# --------------------------------------------------------------------- dream
@app.get("/api/dream")
def dream(request: Request) -> dict:
    viewer(request)
    need_ready()
    return rt.dream_status()


@app.post("/api/dream/run")
def dream_run(request: Request) -> dict:
    viewer(request)
    need_ready()
    if not rt.stores.pipeline or not rt.settings.is_app:
        raise HTTPException(409, "The pipeline belongs to the deployed app's identity. Start runs from the deployed app.")
    try:
        return rt.start_dream(trigger="manual")
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        text = str(exc)
        if "ABORTED" in text or "in progress" in text.lower():
            raise HTTPException(409, "A dreaming run is already in progress.") from None
        raise HTTPException(502, f"The pipeline run could not be started: {text[:300]}") from None


@app.get("/api/stream-check")
def stream_check(request: Request) -> StreamingResponse:
    """Five small events, 0.4 s apart. Used to confirm that responses stream through the app proxy."""
    viewer(request)

    def events() -> Iterator[str]:
        for n in range(5):
            yield f"data: {json.dumps({'n': n})}\n\n"
            time.sleep(0.4)

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"})


# ------------------------------------------------------------ behind the scenes
@app.get("/api/sql")
def sql(id: str, request: Request, persona: str | None = None) -> dict:  # noqa: A002
    viewer(request)
    need_ready()
    if id not in QUERIES:
        raise HTTPException(404, "Unknown query.")
    actor = persona_or_404(persona)["actor_id"] if persona else None
    if QUERIES[id]["actor"] and not actor:
        raise HTTPException(400, "This query needs a shopper.")
    return rt.lakebase.run(id, actor)


@app.get("/api/evaluation")
def evaluation(request: Request, refresh: bool = False) -> dict:
    """The latest offline evaluation runs (memory on, memory off) from the MLflow experiment."""
    viewer(request)
    if rt.settings.experiment_id and not tracing.status.get("enabled"):
        # MLflow is pointed at the workspace during startup. Reading runs before that would use
        # MLflow's local default store, so answer "not ready" and do not cache it.
        return {"available": False, "detail": "The evaluation runs are read once tracing has started. "
                                              "Try again in a moment.",
                "experiment_url": None, "dataset": None, "runs": [], "generated_at": time.time()}
    cache = rt.evaluation_cache
    if cache["payload"] is None or refresh or time.time() - cache["at"] > 60:
        cache["payload"] = evals.evaluation_summary(
            (rt.w.config.host or "").rstrip("/"), rt.settings.experiment_id,
            tracing.status.get("workspace_id") or rt.inventory.workspace_id())
        cache["at"] = time.time()
    return cache["payload"]


@app.get("/api/architecture")
def architecture(request: Request, model: str | None = None, refresh: bool = False) -> dict:
    viewer(request)
    need_ready()
    rt.catalogue.load_in_background()  # try the governed table again if an earlier read failed
    return rt.inventory.build(pick_model(model), force=refresh)


# ------------------------------------------------------------------ frontend
if (STATIC_DIR / "assets").exists():
    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")


@app.get("/{full_path:path}")
def spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(404, "Not found")
    candidate = (STATIC_DIR / full_path).resolve()
    if full_path and candidate.is_file() and STATIC_DIR.resolve() in candidate.parents:
        return FileResponse(candidate)
    index = STATIC_DIR / "index.html"
    if index.exists():
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
    return JSONResponse({"detail": "The frontend has not been built yet. The API is available under /api."})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("DATABRICKS_APP_PORT", "8000")))
