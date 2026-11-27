"""Read-only SQL view into the Lakebase Postgres databases behind the managed stores.

The memory store and the session store are each one Postgres database in a
Lakebase project inside the workspace. This module runs a small set of fixed,
parameterised SELECT statements so the demo can show the real rows.

The app authenticates as its own identity with a short-lived OAuth database
credential minted by the Databricks SDK. No password is stored anywhere.
"""
from __future__ import annotations

import logging
import os
import threading
import time
from typing import Any

from databricks.sdk import WorkspaceClient

from config import Settings

log = logging.getLogger("insurance.lakebase")

QUERIES: dict[str, dict[str, Any]] = {
    "memory_entries": {
        "title": "Derived memory for this shopper",
        "database": "memory",
        "actor": True,
        "sql": (
            "SELECT path, description, left(content, 140) AS content, source_type,\n"
            "       (content_vector IS NOT NULL) AS embedded, update_time_ms AS updated\n"
            "FROM memory.memory_entries\n"
            "WHERE actor_id = %(actor)s\n"
            "ORDER BY path"
        ),
    },
    "session_items": {
        "title": "Raw conversation items for this shopper",
        "database": "session",
        "actor": True,
        "sql": (
            "SELECT s.metadata->>'title' AS conversation, i.position,\n"
            "       i.data->>'type' AS item_type,\n"
            "       coalesce(i.data->>'role', i.data->>'name') AS role_or_tool,\n"
            "       left(coalesce(i.data->>'content', i.data->>'arguments', i.data->>'output'), 110) AS preview,\n"
            "       i.create_time\n"
            "FROM public.session_items i\n"
            "JOIN public.sessions s USING (session_id)\n"
            "WHERE s.actor_id = %(actor)s\n"
            "ORDER BY i.create_time DESC, i.position DESC\n"
            "LIMIT 25"
        ),
    },
    "memory_indexes": {
        "title": "How memory is stored for hybrid search",
        "database": "memory",
        "actor": False,
        "sql": (
            "SELECT 'column' AS kind, column_name::text AS name, udt_name::text AS definition\n"
            "FROM information_schema.columns\n"
            "WHERE table_schema = 'memory' AND table_name = 'memory_entries'\n"
            "  AND column_name IN ('content_tsvector', 'content_vector')\n"
            "UNION ALL\n"
            "SELECT 'index', indexname::text, indexdef::text\n"
            "FROM pg_indexes\n"
            "WHERE schemaname = 'memory' AND tablename = 'memory_entries'\n"
            "ORDER BY kind, name"
        ),
    },
    "shoppers": {
        "title": "Every shopper in the memory store",
        "database": "memory",
        "actor": False,
        "sql": (
            "SELECT actor_id, count(*) AS entries, max(update_time_ms) AS last_update\n"
            "FROM memory.memory_entries\n"
            "GROUP BY actor_id\n"
            "ORDER BY entries DESC"
        ),
    },
    "session_counts": {
        "title": "Conversations and items per shopper",
        "database": "session",
        "actor": False,
        "sql": (
            "SELECT s.actor_id, count(DISTINCT s.session_id) AS conversations, count(i.item_id) AS items\n"
            "FROM public.sessions s\n"
            "LEFT JOIN public.session_items i USING (session_id)\n"
            "GROUP BY s.actor_id\n"
            "ORDER BY items DESC"
        ),
    },
}


class Lakebase:
    def __init__(self, w: WorkspaceClient, settings: Settings):
        self.w = w
        self.settings = settings
        self.project: str | None = None
        self.branch: str | None = None
        self.endpoint: str | None = None
        self.host: str | None = None
        self.memory_db: str | None = None
        self.session_db: str | None = None
        self.user: str | None = None
        self.error: str | None = None
        self._token: tuple[str, float] | None = None
        self._lock = threading.Lock()

    def configure(self, memory_store) -> None:
        """Resolve project, endpoint and database names from the memory store's backend id."""
        if os.getenv("DEMO_INSPECT_LAKEBASE", "0") != "1":
            self.error = "Direct database inspection is optional and disabled. Use the managed stores API."
            return
        try:
            backend = (memory_store.storage_backend or {}).get("backend_id") or ""
            # projects/<project>/branches/<branch>/databases/<database>
            parts = backend.split("/")
            self.project, self.branch, self.memory_db = parts[1], parts[3], parts[5]
            self.session_db = f"session-{self.settings.session_store}"
            self.endpoint = f"projects/{self.project}/branches/{self.branch}/endpoints/primary"
            endpoint = self.w.postgres.get_endpoint(name=self.endpoint)
            self.host = endpoint.status.hosts.host
            me = self.w.current_user.me()
            self.user = me.user_name
            self.error = None
        except Exception as exc:  # noqa: BLE001
            self.error = f"{type(exc).__name__}: {exc}"
            log.warning("lakebase configuration failed: %s", self.error)

    @property
    def available(self) -> bool:
        return bool(self.host and self.memory_db and not self.error)

    def _password(self) -> str:
        with self._lock:
            if self._token and self._token[1] > time.time() + 120:
                return self._token[0]
            cred = self.w.postgres.generate_database_credential(endpoint=self.endpoint)
            self._token = (cred.token, time.time() + 45 * 60)
            return cred.token

    def _connect(self, database: str):
        import psycopg

        return psycopg.connect(
            host=self.host, port=5432, dbname=database, user=self.user, password=self._password(),
            sslmode="require", connect_timeout=10, autocommit=True,
            options="-c default_transaction_read_only=on -c statement_timeout=8000",
        )

    def run(self, query_id: str, actor: str | None = None) -> dict:
        if query_id not in QUERIES:
            raise KeyError(query_id)
        spec = QUERIES[query_id]
        database = self.memory_db if spec["database"] == "memory" else self.session_db
        out = {"id": query_id, "title": spec["title"], "sql": spec["sql"], "database": database,
               "project": self.project, "columns": [], "rows": [], "error": None, "ms": None}
        if not self.available:
            out["error"] = self.error or "The Lakebase connection is not configured."
            return out
        started = time.monotonic()
        try:
            with self._connect(database) as conn, conn.cursor() as cur:
                cur.execute(spec["sql"], {"actor": actor} if spec["actor"] else None)
                out["columns"] = [d.name for d in cur.description]
                out["rows"] = [[_cell(v) for v in row] for row in cur.fetchall()]
        except Exception as exc:  # noqa: BLE001
            out["error"] = f"{type(exc).__name__}: {str(exc).strip()[:300]}"
            log.warning("lakebase query %s failed: %s", query_id, out["error"])
        out["ms"] = round((time.monotonic() - started) * 1000)
        return out

    def counts(self) -> dict:
        """Row counts for the architecture view. Never raises."""
        stats = {"memory_entries": None, "actors": None, "sessions": None, "session_items": None, "error": None}
        if not self.available:
            stats["error"] = self.error or "not configured"
            return stats
        try:
            with self._connect(self.memory_db) as conn, conn.cursor() as cur:
                cur.execute("SELECT count(*), count(DISTINCT actor_id) FROM memory.memory_entries")
                stats["memory_entries"], stats["actors"] = cur.fetchone()
            with self._connect(self.session_db) as conn, conn.cursor() as cur:
                cur.execute("SELECT (SELECT count(*) FROM public.sessions), (SELECT count(*) FROM public.session_items)")
                stats["sessions"], stats["session_items"] = cur.fetchone()
        except Exception as exc:  # noqa: BLE001
            stats["error"] = f"{type(exc).__name__}: {str(exc).strip()[:200]}"
        return stats


def _cell(value: Any) -> Any:
    if value is None or isinstance(value, (bool, int, float)):
        return value
    return str(value)
