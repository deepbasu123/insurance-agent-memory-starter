"""MLflow tracing for the agent loop. Every helper is a safe no-op when tracing is off.

Tracing is enabled only when MLFLOW_EXPERIMENT_ID is set (app.yaml sets it for the
deployed app). A tracing failure must never break a shopper's turn.
"""
from __future__ import annotations

import contextlib
import logging
import os
from typing import Any, Iterator
from urllib.parse import quote

log = logging.getLogger("insurance.tracing")

_enabled = False
_mlflow = None
status = {"enabled": False, "detail": "MLFLOW_EXPERIMENT_ID is not set"}


def configure() -> None:
    global _enabled, _mlflow
    experiment_id = os.getenv("MLFLOW_EXPERIMENT_ID")
    if not experiment_id:
        return
    try:
        import mlflow

        profile = os.getenv("DATABRICKS_CONFIG_PROFILE")
        warehouse = os.getenv("DATABRICKS_WAREHOUSE_ID")
        if warehouse and not os.getenv("MLFLOW_TRACING_SQL_WAREHOUSE_ID"):
            os.environ["MLFLOW_TRACING_SQL_WAREHOUSE_ID"] = warehouse
        mlflow.set_tracking_uri(f"databricks://{profile}" if profile else "databricks")
        mlflow.set_experiment(experiment_id=experiment_id)
        _mlflow = mlflow
        _enabled = True
        status.update(enabled=True, detail=f"experiment {experiment_id}", experiment_id=experiment_id)
        log.info("tracing enabled for experiment %s", experiment_id)
    except Exception as exc:  # noqa: BLE001
        status.update(enabled=False, detail=f"{type(exc).__name__}: {exc}")
        log.warning("tracing disabled: %s", exc)


@contextlib.contextmanager
def turn_span(name: str, *, session_id: str, actor: str, inputs: Any = None) -> Iterator[Any]:
    if not _enabled:
        yield None
        return
    try:
        cm = _mlflow.start_span(name=name, span_type="AGENT")
        span = cm.__enter__()
    except Exception as exc:  # noqa: BLE001
        log.warning("could not start trace: %s", exc)
        yield None
        return
    try:
        try:
            _mlflow.update_current_trace(
                metadata={"mlflow.trace.session": session_id, "mlflow.trace.user": actor},
                tags={"app": "insurance-agent-memory"})
            if inputs is not None:
                span.set_inputs(inputs)
        except Exception as exc:  # noqa: BLE001
            log.debug("trace metadata failed: %s", exc)
        yield span
    finally:
        with contextlib.suppress(Exception):
            cm.__exit__(None, None, None)


@contextlib.contextmanager
def span(name: str, span_type: str, inputs: Any = None) -> Iterator[Any]:
    if not _enabled:
        yield None
        return
    try:
        cm = _mlflow.start_span(name=name, span_type=span_type)
        sp = cm.__enter__()
    except Exception as exc:  # noqa: BLE001
        log.debug("could not start span %s: %s", name, exc)
        yield None
        return
    try:
        if inputs is not None:
            with contextlib.suppress(Exception):
                sp.set_inputs(inputs)
        yield sp
    finally:
        with contextlib.suppress(Exception):
            cm.__exit__(None, None, None)


def set_outputs(sp: Any, outputs: Any) -> None:
    if sp is None:
        return
    with contextlib.suppress(Exception):
        sp.set_outputs(outputs)


def set_usage(sp: Any, model: str, usage: dict) -> None:
    """Attach token usage so the MLflow trace view shows it per model call."""
    if sp is None:
        return
    with contextlib.suppress(Exception):
        tokens_in = int(usage.get("prompt_tokens") or usage.get("input_tokens") or 0)
        tokens_out = int(usage.get("completion_tokens") or usage.get("output_tokens") or 0)
        sp.set_attribute("mlflow.chat.tokenUsage", {
            "input_tokens": tokens_in, "output_tokens": tokens_out, "total_tokens": tokens_in + tokens_out})
        sp.set_attribute("model", model)


def trace_id(sp: Any) -> str | None:
    if sp is None:
        return None
    with contextlib.suppress(Exception):
        return sp.trace_id or sp.request_id
    return None


def span_id(sp: Any) -> str | None:
    if sp is None:
        return None
    with contextlib.suppress(Exception):
        return sp.span_id
    return None


def set_workspace(workspace_id: str | None) -> None:
    """Remember the workspace id so trace links carry it (`o=`)."""
    if workspace_id:
        status["workspace_id"] = str(workspace_id)


def trace_url(host: str, value: str | None, span: str | None = None) -> str | None:
    """Workspace link to one trace, optionally with one span selected.

    Traces stored in Unity Catalog are addressed by their full id, trace:/<catalog>.<schema>.<prefix>/<hex>.
    The Traces tab takes that id in `traceId` (and in `selectedEvaluationId` on older builds), a span
    in `spanId`, and the SQL warehouse it reads the tables with in `sqlWarehouseId`.
    """
    experiment_id = status.get("experiment_id")
    if not value or not experiment_id:
        return None
    encoded = quote(value, safe="")
    params = []
    if status.get("workspace_id"):
        params.append(f"o={status['workspace_id']}")
    params += [f"selectedEvaluationId={encoded}", f"traceId={encoded}"]
    if span:
        params.append(f"spanId={quote(span, safe='')}")
    warehouse = os.getenv("MLFLOW_TRACING_SQL_WAREHOUSE_ID") or os.getenv("DATABRICKS_WAREHOUSE_ID")
    if warehouse:
        params.append(f"sqlWarehouseId={warehouse}")
    return f"{host.rstrip('/')}/ml/experiments/{experiment_id}/traces?" + "&".join(params)
