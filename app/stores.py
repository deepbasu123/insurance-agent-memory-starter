"""Managed Agent Memory, Agent Sessions and the memory pipeline.

Everything here calls the real Databricks services through the AgentKit SDK
(`databricks_agentkit`) or the documented REST API under /api/2.0/agents.
There is no mock path.

Ownership model: the Databricks App's service principal creates the memory
store, the session store and the memory pipeline. A pipeline runs as the identity
that created it, and that identity needs full access to both stores. The presenter
is granted WRITE on both stores so they can inspect the same data from the workspace.
"""
from __future__ import annotations

import logging
import threading
import time
from datetime import datetime, timezone
from typing import Any, Callable, Iterable, TypeVar

from databricks.sdk import WorkspaceClient
from databricks_agentkit import AgentKitClient

from config import DREAMER_INSTRUCTIONS, PERSONAS, Settings

log = logging.getLogger("insurance.stores")
T = TypeVar("T")

TOOL_SOURCE = "MANAGED_MEMORY_ENTRY_SOURCE_TYPE_AGENT"

_TRANSIENT = ("Response ended prematurely", "Connection reset", "ChunkedEncodingError",
              "RemoteDisconnected", "temporarily unavailable", "TEMPORARILY_UNAVAILABLE",
              "DEADLINE_EXCEEDED", "Read timed out", "502", "503", "504")


def retry(fn: Callable[[], T], attempts: int = 3, base_delay: float = 0.4) -> T:
    """Retry transient failures of the Beta store APIs (dropped responses, 5xx)."""
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            return fn()
        except Exception as exc:  # noqa: BLE001 - classify, then re-raise
            text = f"{type(exc).__name__}: {exc}"
            if not any(marker in text for marker in _TRANSIENT) or attempt == attempts - 1:
                raise
            last = exc
            time.sleep(base_delay * (attempt + 1))
    raise last  # pragma: no cover


def iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")
    return str(value)


def entry_dict(m) -> dict:
    return {
        "id": m.id,
        "path": m.path,
        "content": m.content or "",
        "description": m.description or "",
        "source_type": m.source_type or "",
        "session_id": m.session_id,
        "create_time": iso(m.create_time),
        "update_time": iso(m.update_time),
    }


class Stores:
    def __init__(self, w: WorkspaceClient, settings: Settings):
        self.w = w
        self.settings = settings
        self.kit = AgentKitClient(w)
        self.memory = None
        self.sessions = None
        self.pipeline: dict | None = None
        self.ready = False
        self.setup_log: list[dict] = []
        self.setup_error: str | None = None
        self._lock = threading.RLock()
        self._source_type_supported = True
        self.me = None

    # ------------------------------------------------------------------ setup
    def _note(self, step: str, detail: str, ok: bool = True) -> None:
        log.info("setup %s: %s", step, detail)
        self.setup_log.append({"step": step, "detail": detail, "ok": ok, "at": iso(datetime.now(timezone.utc))})

    def ensure(self) -> None:
        """Create or open the stores and the pipeline. Idempotent."""
        with self._lock:
            self.setup_error = None
            try:
                self.me = self.w.current_user.me()
                self._ensure_memory_store()
                self._ensure_session_store()
                self._grant_presenter()
                self._ensure_pipeline()
                self.ready = True
            except Exception as exc:  # noqa: BLE001 - surfaced through /api/health
                self.setup_error = f"{type(exc).__name__}: {exc}"
                self._note("error", self.setup_error, ok=False)
                log.exception("store setup failed")

    def _ensure_memory_store(self) -> None:
        name = self.settings.memory_store
        existing = [s for s in retry(lambda: list(self.kit.memory_stores.list())) if s.id == name]
        if existing:
            self.memory = existing[0]
            self._note("memory_store", f"opened {self.memory.name}")
        else:
            self._require_app("memory store")
            self.memory = retry(lambda: self.kit.memory_stores.create(
                name, description="Insurance Memory agent memory demo. Derived shopper memory. Synthetic data."))
            self._note("memory_store", f"created {self.memory.name}")

    def _ensure_session_store(self) -> None:
        name = self.settings.session_store
        existing = [s for s in retry(lambda: list(self.kit.session_stores.list()))
                    if s.name.removeprefix("session-stores/") == name]
        if existing:
            self.sessions = existing[0]
            self._note("session_store", f"opened {self.sessions.name}")
        else:
            self._require_app("session store")
            self.sessions = retry(lambda: self.kit.session_stores.create(
                name, description="Insurance Memory agent memory demo. Raw shopper conversations. Synthetic data."))
            self._note("session_store", f"created {self.sessions.name}")

    def _require_app(self, what: str) -> None:
        if not self.settings.is_app:
            raise RuntimeError(f"The {what} does not exist yet. The deployed app creates it under its own "
                               f"identity; deploy the app once before running locally.")

    def _grant_presenter(self) -> None:
        presenter = self.settings.presenter
        if not presenter or not self.settings.is_app:
            return
        for label, store in (("memory", self.memory), ("session", self.sessions)):
            try:
                retry(lambda s=store: s.grant_permission(presenter, principal_type="USER", permission="WRITE"))
                self._note("grant", f"{presenter} has WRITE on the {label} store")
            except Exception as exc:  # noqa: BLE001 - not fatal for the demo
                self._note("grant", f"could not grant {presenter} on the {label} store: {exc}", ok=False)

    @property
    def memory_resource(self) -> str:
        return f"memory-stores/{self.settings.memory_store}"

    @property
    def session_resource(self) -> str:
        return f"session-stores/{self.settings.session_store}"

    def _list_pipelines(self) -> list[dict]:
        out, token = [], None
        while True:
            query = {"page_size": 100}
            if token:
                query["page_token"] = token
            data = retry(lambda: self.w.api_client.do("GET", "/api/2.0/agents/memory-pipelines", query=query))
            out.extend(data.get("memory_pipelines", []))
            token = data.get("next_page_token")
            if not token:
                return out

    def _ensure_pipeline(self) -> None:
        for p in self._list_pipelines():
            if p.get("memory_store") == self.memory_resource and p.get("session_store") == self.session_resource:
                self.pipeline = p
                self._note("pipeline", f"opened {p['name']}")
                self._sync_pipeline_policy()
                return
        if not self.settings.is_app:
            self._note("pipeline", "not created in local mode; the app identity creates it", ok=False)
            return
        body = {
            "display_name": "Demo shopper memory dreaming",
            "memory_store": self.memory_resource,
            "session_store": self.session_resource,
            "dreamer_policy": {
                "model": self.settings.dreamer_model,
                "trigger": "MANUAL_ONLY",
                "instructions": DREAMER_INSTRUCTIONS,
            },
        }
        self.pipeline = retry(lambda: self.w.api_client.do("POST", "/api/2.0/agents/memory-pipelines", body=body))
        self._note("pipeline", f"created {self.pipeline['name']}")

    def _sync_pipeline_policy(self) -> None:
        """Keep the deployed pipeline's model and instructions in line with this code."""
        if not self.settings.is_app or not self.pipeline:
            return
        policy = self.pipeline.get("dreamer_policy") or {}
        wanted = {"model": self.settings.dreamer_model, "instructions": DREAMER_INSTRUCTIONS}
        changed = {k: v for k, v in wanted.items() if policy.get(k) != v}
        if not changed:
            return
        name = self.pipeline["name"]
        try:
            self.pipeline = retry(lambda: self.w.api_client.do(
                "PATCH", f"/api/2.0/agents/{name}",
                query={"update_mask": ",".join(f"dreamer_policy.{k}" for k in changed)},
                body={"name": name, "dreamer_policy": changed}))
            self._note("pipeline", f"updated {', '.join(changed)} on {name}")
        except Exception as exc:  # noqa: BLE001 - the old policy still works
            self._note("pipeline", f"could not update the pipeline policy: {exc}", ok=False)

    # --------------------------------------------------------------- memories
    def list_entries(self, actor: str) -> list[dict]:
        entries = retry(lambda: [entry_dict(m) for m in self.memory.list(actor_id=actor, page_size=100)])
        return sorted(entries, key=lambda e: e["path"])

    def get_entry_by_path(self, actor: str, path: str) -> dict | None:
        found = retry(lambda: [m for m in self.memory.list(actor_id=actor, path=path) if m.path == path])
        return entry_dict(found[0]) if found else None

    def search_entries(self, actor: str, query: str, limit: int = 5) -> list[dict]:
        results = retry(lambda: self.memory.search(actor_id=actor, query=query, limit=limit))
        return [dict(entry_dict(r.memory), score=r.score) for r in results]

    def save_entry(self, actor: str, path: str, content: str, description: str | None) -> tuple[dict, dict | None]:
        """Create or replace the entry at `path`. Returns (after, before)."""
        before_objs = retry(lambda: [m for m in self.memory.list(actor_id=actor, path=path) if m.path == path])
        if before_objs:
            before = entry_dict(before_objs[0])
            updated = retry(lambda: before_objs[0].update(content=content, description=description or None))
            return entry_dict(updated), before
        created = self._create_entry(actor, path, content, description)
        return entry_dict(created), None

    def _create_entry(self, actor: str, path: str, content: str, description: str | None):
        if self._source_type_supported:
            try:
                return retry(lambda: self.memory.add(actor_id=actor, path=path, content=content,
                                                     description=description or None, source_type=TOOL_SOURCE))
            except Exception as exc:  # noqa: BLE001
                if "ALREADY_EXISTS" in str(exc):
                    raise
                log.warning("source_type rejected, writing without it: %s", exc)
                self._source_type_supported = False
        return retry(lambda: self.memory.add(actor_id=actor, path=path, content=content,
                                             description=description or None))

    def delete_entry_by_path(self, actor: str, path: str) -> list[dict]:
        found = retry(lambda: [m for m in self.memory.list(actor_id=actor, path=path) if m.path == path])
        for m in found:
            retry(m.delete)
        return [entry_dict(m) for m in found]

    def delete_entry_by_id(self, actor: str, entry_id: str) -> dict | None:
        for m in retry(lambda: list(self.memory.list(actor_id=actor, page_size=100))):
            if m.id == entry_id:
                retry(m.delete)
                return entry_dict(m)
        return None

    # --------------------------------------------------------------- sessions
    def create_session(self, actor: str, session_id: str, metadata: dict[str, str]):
        return retry(lambda: self.sessions.add(actor_id=actor, session_id=session_id, metadata=metadata))

    def get_session(self, actor: str, session_id: str):
        session = retry(lambda: self.sessions.get(session_id))
        if session.actor_id != actor:
            raise KeyError(session_id)
        return session

    def list_sessions(self, actor: str) -> list[dict]:
        sessions = retry(lambda: [s for s in self.sessions.list(filter=f'actor_id = "{actor}"',
                                                                order_by="create_time desc", page_size=100)
                                  if s.actor_id == actor])
        return [{
            "session_id": s.session_id,
            "title": (s.metadata or {}).get("title", "Conversation"),
            "kind": (s.metadata or {}).get("kind", "chat"),
            "simulated_date": (s.metadata or {}).get("simulated_date"),
            "seed_version": (s.metadata or {}).get("seed_version"),
            "create_time": iso(s.create_time),
            "last_activity_time": iso(s.last_activity_time),
        } for s in sessions]

    def session_items(self, session) -> list[dict]:
        return retry(lambda: [{"item_id": i.item_id, "data": i.data, "create_time": iso(i.create_time)}
                              for i in session.list_items(order_by="create_time asc", page_size=100)])

    def append(self, session, items: list[dict]) -> None:
        if items:
            retry(lambda: session.append_items(items))

    def delete_session(self, session) -> None:
        retry(lambda: session.delete(force=True))

    def forget_actor(self, actor: str) -> dict:
        """Delete an actor's raw sessions first, then their derived memory."""
        sessions = retry(lambda: [s for s in self.sessions.list(filter=f'actor_id = "{actor}"', page_size=100)
                                  if s.actor_id == actor])
        for s in sessions:
            self.delete_session(s)
        entries = retry(lambda: list(self.memory.list(actor_id=actor, page_size=100)))
        for m in entries:
            retry(m.delete)
        return {"deleted_sessions": len(sessions), "deleted_memories": len(entries)}

    # --------------------------------------------------------------- pipeline
    def pipeline_id(self) -> str | None:
        return self.pipeline["name"].split("/")[-1] if self.pipeline else None

    def refresh_pipeline(self) -> dict | None:
        if not self.pipeline:
            return None
        self.pipeline = retry(lambda: self.w.api_client.do("GET", f"/api/2.0/agents/{self.pipeline['name']}"))
        return self.pipeline

    def start_run(self) -> dict:
        if not self.pipeline:
            raise RuntimeError("The memory pipeline is not available in this mode.")
        run = retry(lambda: self.w.api_client.do("POST", f"/api/2.0/agents/{self.pipeline['name']}/run", body={}),
                    attempts=1)
        return self._run_dict(run)

    def list_runs(self, limit: int = 8) -> list[dict]:
        if not self.pipeline:
            return []
        data = retry(lambda: self.w.api_client.do(
            "GET", f"/api/2.0/agents/{self.pipeline['name']}/runs", query={"page_size": limit}))
        runs = data.get("memory_pipeline_runs") or data.get("pipeline_runs") or data.get("runs") or []
        return [self._run_dict(r) for r in runs]

    def get_run(self, run_name: str) -> dict:
        return self._run_dict(retry(lambda: self.w.api_client.do("GET", f"/api/2.0/agents/{run_name}")))

    @staticmethod
    def _run_dict(run: dict) -> dict:
        out = dict(run)
        out["run_id"] = run.get("name", "").split("/")[-1]
        return out

    def job_run(self, run_id: str) -> dict | None:
        """The serverless job run behind a pipeline run (same id), with task states."""
        try:
            r = self.w.jobs.get_run(int(run_id))
        except Exception as exc:  # noqa: BLE001 - optional detail
            log.info("job run %s not readable: %s", run_id, exc)
            return None
        tasks = []
        for t in (r.tasks or []):
            state = t.state
            tasks.append({
                "task_key": t.task_key,
                "life_cycle_state": getattr(getattr(state, "life_cycle_state", None), "value", None),
                "result_state": getattr(getattr(state, "result_state", None), "value", None),
                "start_time": t.start_time, "end_time": t.end_time,
            })
        return {
            "job_id": r.job_id, "run_id": r.run_id, "run_name": r.run_name, "run_page_url": r.run_page_url,
            "start_time": r.start_time, "end_time": r.end_time,
            "life_cycle_state": getattr(getattr(r.state, "life_cycle_state", None), "value", None),
            "result_state": getattr(getattr(r.state, "result_state", None), "value", None),
            "tasks": sorted(tasks, key=lambda t: t["start_time"] or 0),
        }

    # ----------------------------------------------------------------- stats
    def snapshot(self, actors: Iterable[str] | None = None) -> dict[str, list[dict]]:
        actors = list(actors) if actors else [p["actor_id"] for p in PERSONAS]
        return {a: self.list_entries(a) for a in actors}


def diff_entries(before: list[dict], after: list[dict]) -> list[dict]:
    """Path-level diff between two listings of one actor's memory."""
    b = {e["path"]: e for e in before}
    a = {e["path"]: e for e in after}
    changes = []
    for path in sorted(set(a) | set(b)):
        if path not in b:
            changes.append({"op": "created", "path": path, "before": None, "after": a[path]})
        elif path not in a:
            changes.append({"op": "deleted", "path": path, "before": b[path], "after": None})
        elif (a[path]["content"], a[path]["description"]) != (b[path]["content"], b[path]["description"]):
            changes.append({"op": "updated", "path": path, "before": b[path], "after": a[path]})
    return changes
