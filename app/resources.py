"""Inventory of everything this demo runs on, with links into the workspace."""
from __future__ import annotations

import logging
import os
import time
from typing import Any
from urllib.parse import quote

from databricks.sdk import WorkspaceClient

import evals
from config import Settings

log = logging.getLogger("insurance.resources")


class Inventory:
    def __init__(self, w: WorkspaceClient, settings: Settings, stores, catalogue, lakebase):
        self.w = w
        self.settings = settings
        self.stores = stores
        self.catalogue = catalogue
        self.lakebase = lakebase
        self.host = (w.config.host or "").rstrip("/")
        self._static: dict[str, Any] | None = None
        self._static_complete = False
        self._static_at = 0.0
        self._live: dict[str, Any] | None = None

    # ------------------------------------------------------------ static facts
    def _load_static(self) -> dict:
        # Complete facts are kept for the life of the process. A partial read (an API call failed)
        # is kept for a minute, then tried again. Nothing is kept before the stores are ready.
        if self._static is not None and (self._static_complete or time.time() - self._static_at < 60):
            return self._static
        info: dict[str, Any] = {"workspace_id": None, "app": {}, "warehouse": {}, "project": {}, "experiment": {}}
        try:
            info["workspace_id"] = str(self.w.get_workspace_id())
        except Exception as exc:  # noqa: BLE001
            log.info("workspace id unavailable: %s", exc)
        try:
            app = self.w.api_client.do("GET", f"/api/2.0/apps/{self.settings.app_name}")
            info["app"] = {
                "url": app.get("url"),
                "sp_client_id": app.get("service_principal_client_id"),
                "sp_id": app.get("service_principal_id"),
                "sp_name": app.get("service_principal_name"),
                "compute_size": app.get("compute_size"),
                "source_path": (app.get("active_deployment") or {}).get("source_code_path")
                or self.settings.source_path,
            }
        except Exception as exc:  # noqa: BLE001
            log.info("app details unavailable: %s", exc)
        if self.settings.warehouse_id:
            try:
                wh = self.w.warehouses.get(self.settings.warehouse_id)
                info["warehouse"] = {"id": wh.id, "name": wh.name, "size": wh.cluster_size,
                                     "serverless": wh.enable_serverless_compute}
            except Exception as exc:  # noqa: BLE001
                info["warehouse"] = {"id": self.settings.warehouse_id, "name": "SQL warehouse"}
                log.info("warehouse details unavailable: %s", exc)
        if self.lakebase.project:
            try:
                project = self.w.postgres.get_project(name=f"projects/{self.lakebase.project}")
                status = project.status
                branch_uid = None
                try:
                    branch = self.w.postgres.get_branch(
                        name=f"projects/{self.lakebase.project}/branches/{self.lakebase.branch}")
                    branch_uid = branch.uid
                except Exception as exc:  # noqa: BLE001
                    log.info("lakebase branch details unavailable: %s", exc)
                info["project"] = {
                    "uid": project.uid,
                    "branch_uid": branch_uid,
                    "pg_version": getattr(status, "pg_version", None),
                    "min_cu": getattr(getattr(status, "default_endpoint_settings", None), "autoscaling_limit_min_cu", None),
                    "max_cu": getattr(getattr(status, "default_endpoint_settings", None), "autoscaling_limit_max_cu", None),
                }
            except Exception as exc:  # noqa: BLE001
                log.info("lakebase project details unavailable: %s", exc)
        if self.settings.experiment_id:
            try:
                exp = self.w.experiments.get_experiment(self.settings.experiment_id)
                info["experiment"] = {"id": self.settings.experiment_id, "name": exp.experiment.name}
            except Exception as exc:  # noqa: BLE001
                info["experiment"] = {"id": self.settings.experiment_id, "name": "MLflow experiment"}
                log.info("experiment details unavailable: %s", exc)
        if self.stores.ready and (self.lakebase.project or self.lakebase.error):
            self._static = info
            self._static_at = time.time()
            self._static_complete = bool(info["workspace_id"] and info["app"]
                                         and (info["project"].get("uid") or self.lakebase.error))
        return info

    def workspace_id(self) -> str | None:
        return self._load_static().get("workspace_id")

    def _ws(self, path: str) -> str:
        """A workspace URL. `o=` pins the workspace for people who are signed in to several."""
        workspace_id = (self._static or {}).get("workspace_id")
        if not workspace_id or "#" in path:
            return f"{self.host}{path}"
        return f"{self.host}{path}{'&' if '?' in path else '?'}o={workspace_id}"

    # ------------------------------------------------------------------ links
    def _lakebase_urls(self, info: dict) -> tuple[str, str]:
        project_uid = info["project"].get("uid")
        branch_uid = info["project"].get("branch_uid")
        project_url = self._ws(f"/lakebase/projects/{project_uid}") if project_uid else self._ws("/lakebase")
        databases_url = (self._ws(f"/lakebase/projects/{project_uid}/branches/{branch_uid}/roles-and-databases")
                         if project_uid and branch_uid else project_url)
        return project_url, databases_url

    def _tables_url(self, info: dict, database: str | None) -> str:
        """The Tables view of one database in the Lakebase project."""
        project_uid = info["project"].get("uid")
        branch_uid = info["project"].get("branch_uid")
        if not (project_uid and branch_uid and database):
            return self._lakebase_urls(info)[1]
        return self._ws(f"/lakebase/projects/{project_uid}/branches/{branch_uid}/tables"
                        f"?database={quote(database, safe='')}")

    def links(self, model: str) -> dict[str, dict]:
        """Where each part of a turn lives in the workspace. Used for the links on every step."""
        s = self.settings
        info = self._load_static()
        project_url, databases_url = self._lakebase_urls(info)
        out: dict[str, dict] = {
            "memory_store": {"label": f"Memory database {self.lakebase.memory_db or s.memory_store} in Lakebase "
                                      f"(schema memory, table memory_entries)",
                             "url": self._tables_url(info, self.lakebase.memory_db), "kind": "Lakebase"},
            "session_store": {"label": f"Session database {self.lakebase.session_db or s.session_store} in Lakebase "
                                       f"(tables sessions and session_items)",
                              "url": self._tables_url(info, self.lakebase.session_db), "kind": "Lakebase"},
            "databases": {"label": "Both store databases in the Lakebase project", "url": databases_url,
                          "kind": "Lakebase"},
            "lakebase": {"label": "Lakebase project", "url": project_url, "kind": "Lakebase"},
            "model_service": {"label": f"Model service {model}",
                              "url": self._ws(f"/explore/data/model-services/{model.replace('.', '/')}"),
                              "kind": "Unity Gateway"},
            "catalogue": {"label": f"Products table {s.products_table}",
                          "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/products"), "kind": "Unity Catalog"},
            # A pipeline run is an internal job run, which the Jobs pages do not show. Its records are rows
            # in the memory database, so that is where the link goes.
            "pipeline": {"label": "Memory database in Lakebase. Pipeline runs are in the table dreamer_runs (schema memory)",
                         "url": self._tables_url(info, self.lakebase.memory_db), "kind": "Lakebase"},
            "gateway": {"label": "Unity Gateway", "url": self._ws("/ml/ai-gateway"), "kind": "Unity Gateway"},
            "app": {"label": f"App {s.app_name}", "url": self._ws(f"/apps/{s.app_name}"), "kind": "Apps"},
        }
        if s.warehouse_id:
            out["warehouse"] = {"label": "SQL warehouse", "url": self._ws(f"/sql/warehouses/{s.warehouse_id}"),
                                "kind": "SQL"}
        if s.experiment_id:
            out["traces"] = {"label": "Traces for every turn",
                             "url": self._ws(f"/ml/experiments/{s.experiment_id}/traces"), "kind": "MLflow"}
            out["evaluation"] = {"label": "Evaluation runs",
                                 "url": self._ws(f"/ml/experiments/{s.experiment_id}/evaluation-runs"),
                                 "kind": "MLflow"}
            out["judge_results"] = {"label": f"Judge results table {s.catalog}.{s.schema}.agent_otel_annotations",
                                    "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/agent_otel_annotations"),
                                    "kind": "Unity Catalog"}
            out["trace_tables"] = {"label": f"Trace table {s.catalog}.{s.schema}.agent_otel_spans",
                                   "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/agent_otel_spans"),
                                   "kind": "Unity Catalog"}
        folder_id = os.getenv("DEMO_SOURCE_FOLDER_ID")
        if folder_id:
            out["source"] = {"label": "App source code", "url": self._ws(f"/browse/folders/{folder_id}"),
                             "kind": "Workspace"}
        return out

    def link(self, target: str, model: str) -> dict | None:
        """The link for one step of a turn, by the target the agent reports."""
        return self.links(model).get(target)

    # ---------------------------------------------------------------- payload
    def _read_live(self) -> dict:
        """Row counts and the latest pipeline run. A few hundred milliseconds to a few seconds."""
        counts = self.lakebase.counts()
        runs: list[dict] = []
        try:
            runs = self.stores.list_runs(limit=5)
        except Exception as exc:  # noqa: BLE001
            log.info("pipeline runs unavailable: %s", exc)
        job = self.stores.job_run(runs[0]["run_id"]) if runs else None
        return {"counts": counts, "runs": runs, "job": job, "at": time.time()}

    def _live_facts(self, force: bool) -> dict:
        """Serve the last reading straight away and refresh it in the background when it is stale."""
        cached = self._live
        if cached is None or force:
            self._live = self._read_live()
            return self._live
        if time.time() - cached["at"] > 15:
            # Stale: read again before answering, so the page never shows old counts.
            try:
                self._live = self._read_live()
            except Exception as exc:  # noqa: BLE001
                log.info("inventory refresh failed, serving the last reading: %s", exc)
        return self._live

    def build(self, model: str, force: bool = False) -> dict:
        s = self.settings
        info = self._load_static()
        live = self._live_facts(force)
        counts, runs, job = live["counts"], live["runs"], live["job"]
        last_run = runs[0] if runs else None
        policy = (self.stores.pipeline or {}).get("dreamer_policy", {})
        pid = self.stores.pipeline_id()
        lakebase_url, databases_url = self._lakebase_urls(info)
        model_path = model.replace(".", "/")
        folder_id = os.getenv("DEMO_SOURCE_FOLDER_ID")
        source_url = (self._ws(f"/browse/folders/{folder_id}") if folder_id
                      else self._ws(f"/#workspace{info['app'].get('source_path') or ''}"))
        sql_editor_hint = (f"Lakebase App, SQL Editor, branch {self.lakebase.branch}, "
                           f"then pick the database")

        resources = [
            {
                "id": "app", "group": "Experience", "kind": "Databricks App",
                "name": s.app_name,
                "what": "The page you are looking at. FastAPI backend and React frontend, hosted on serverless "
                        "app compute and signed in through the workspace.",
                "facts": [f"Compute size {info['app'].get('compute_size') or 'MEDIUM'}",
                          f"Runs as service principal {info['app'].get('sp_name') or ''}".strip()],
                "url": self._ws(f"/apps/{s.app_name}"), "link_label": "Open the app in the workspace",
            },
            {
                "id": "source", "group": "Experience", "kind": "Workspace files",
                # The folder name only: the full path includes the owner's workspace user name.
                "name": "/".join((info["app"].get("source_path") or "").strip("/").split("/")[-2:])
                or "App source code",
                "what": "The deployed source: the agent loop, the memory plugin and tools, and this UI.",
                "facts": ["agent.py holds the plugin + tools loop", "stores.py calls the managed memory APIs"],
                "url": source_url, "link_label": "Browse the source",
            },
            {
                "id": "identity", "group": "Experience", "kind": "Service principal",
                "name": info["app"].get("sp_name") or "App service principal",
                "what": "The app's own identity. It created both stores and the pipeline, and the pipeline runs "
                        "as this identity. Access to shopper memory is a grant on the stores.",
                "facts": [f"Application ID {info['app'].get('sp_client_id') or 'n/a'}"],
                "url": self._ws(f"/settings/workspace/identity-and-access/service-principals/{info['app'].get('sp_id')}")
                if info["app"].get("sp_id") else self._ws("/settings/workspace/identity-and-access/service-principals"),
                "link_label": "Open the service principal",
            },
            {
                "id": "gateway", "group": "Reasoning", "kind": "Unity Gateway model service",
                "name": model,
                "what": "The chat model, called through Unity Gateway's OpenAI-compatible endpoint. Model "
                        "services are Unity Catalog objects, so access is a grant and the model can be swapped "
                        "without touching the agent or its memory.",
                "facts": ["Endpoint /ai-gateway/mlflow/v1/chat/completions",
                          f"Dreaming model {policy.get('model') or s.dreamer_model}"],
                "url": self._ws(f"/explore/data/model-services/{model_path}"),
                "link_label": "Open the model service in Catalog Explorer",
            },
            {
                "id": "session_store", "group": "Memory", "kind": "Agent session store (episodic memory)",
                "name": s.session_store,
                "what": "Every turn is appended here as ordered items: messages, tool calls and tool results. "
                        "Items cannot be edited once appended. This is the input the pipeline distils from.",
                "facts": [_plural(counts["sessions"], "conversation"), _plural(counts["session_items"], "item"),
                          f"Postgres database {self.lakebase.session_db or 'n/a'}",
                          "Tables: public.sessions, public.session_items"],
                "url": self._tables_url(info, self.lakebase.session_db), "link_label": "Open its tables in Lakebase",
                "api": f"/api/2.0/agents/session-stores/{s.session_store}",
            },
            {
                "id": "memory_store", "group": "Memory", "kind": "Agent memory store (derived memory)",
                "name": s.memory_store,
                "what": "What is worth remembering about each shopper, as topic files addressed by path. "
                        "Searched with full-text (BM25) and semantic matching together.",
                "facts": [f"{_plural(counts['memory_entries'], 'entry', 'entries')} for "
                          f"{_plural(counts['actors'], 'shopper')}",
                          f"Postgres database {self.lakebase.memory_db or 'n/a'}",
                          "Table memory.memory_entries: a lakebase_bm25 index plus pgvector embeddings"],
                "url": self._tables_url(info, self.lakebase.memory_db), "link_label": "Open its tables in Lakebase",
                "api": f"/api/2.0/agents/memory-stores/{s.memory_store}",
            },
            {
                "id": "lakebase", "group": "Memory", "kind": "Lakebase Postgres project",
                "name": self.lakebase.project or "Lakebase project",
                "what": "Serverless Postgres inside this workspace. Each store is one database here, so the "
                        "memory can be queried, exported and audited with plain SQL.",
                "facts": [f"Postgres {info['project'].get('pg_version') or ''}".strip(),
                          f"Autoscales {info['project'].get('min_cu')} to {info['project'].get('max_cu')} CU"
                          if info["project"].get("max_cu") else "Autoscaling compute",
                          f"Branch {self.lakebase.branch or 'production'}",
                          f"To run SQL yourself: {sql_editor_hint}"],
                "url": lakebase_url, "link_label": "Open the Lakebase project",
            },
            {
                "id": "pipeline", "group": "Memory", "kind": "Memory pipeline (dreaming)",
                "name": (self.stores.pipeline or {}).get("display_name") or "Memory pipeline",
                "what": "Reads new conversations per shopper, distils durable facts, merges them into topic "
                        "files and tidies the store. Each run is a serverless job.",
                "facts": [f"Trigger {policy.get('trigger') or 'n/a'}",
                          f"Model {policy.get('model') or 'default'}",
                          f"Last run {last_run.get('state')}" if last_run else "No runs yet",
                          "Run records: table memory.dreamer_runs in the memory database"],
                "url": self._tables_url(info, self.lakebase.memory_db),
                "link_label": "Open the run records in Lakebase",
                "api": f"/api/2.0/agents/memory-pipelines/{pid}" if pid else None,
            },
            {
                "id": "catalogue", "group": "Data", "kind": "Unity Catalog table",
                "name": s.products_table,
                "what": "The product catalogue the agent searches: a governed Delta table in Unity Catalog, "
                        "read through the SQL warehouse.",
                "facts": [f"{len(self.catalogue.rows)} rows loaded",
                          {"unity_catalog": "Read from Unity Catalog through the SQL warehouse",
                           "bundled_copy_loading": "Using the bundled copy of the same rows while the SQL warehouse starts",
                           }.get(self.catalogue.source, "Using the bundled copy of the same rows (the table could not be read)")],
                "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/products"),
                "link_label": "Open in Catalog Explorer",
            },
            {
                "id": "warehouse", "group": "Data", "kind": "Serverless SQL warehouse",
                "name": info["warehouse"].get("name") or "SQL warehouse",
                "what": "Runs the catalogue query for the app, and is where analysts query the same data.",
                "facts": [f"Size {info['warehouse'].get('size')}" if info["warehouse"].get("size") else "Serverless"],
                "url": self._ws(f"/sql/warehouses/{s.warehouse_id}") if s.warehouse_id else self._ws("/sql/warehouses"),
                "link_label": "Open the warehouse",
            },
        ]
        if s.experiment_id:
            resources.append({
                "id": "tracing", "group": "Quality", "kind": "MLflow tracing",
                "name": info["experiment"].get("name") or "MLflow experiment",
                "what": "One trace per turn: the memory index load, each model call and each memory tool call, "
                        "with timings and token counts.",
                "facts": [f"Experiment {s.experiment_id}", "Tracing never blocks a turn: spans export in the background"],
                "url": self._ws(f"/ml/experiments/{s.experiment_id}/traces"),
                "link_label": "Open the traces",
            })
            resources.append({
                "id": "trace_tables", "group": "Quality", "kind": "Unity Catalog tables",
                "name": f"{s.catalog}.{s.schema}.agent_otel_spans",
                "what": "Where the traces are stored. Spans are rows in Delta tables, so they can be queried, "
                        "joined and governed like any other data.",
                "facts": ["Tables agent_otel_spans, agent_otel_logs, agent_otel_metrics, agent_otel_annotations"],
                "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/agent_otel_spans"),
                "link_label": "Open in Catalog Explorer",
            })
            resources.append({
                "id": "judges", "group": "Quality", "kind": "Judges on every turn",
                "name": "Up to 3 checks on every turn",
                "what": "After each answer, judges score the turn. MLflow's built-in judges check that it "
                        "answers the question and is safe to show. When memory held something before the turn, "
                        "a custom judge, a model called through Unity Gateway, checks that the answer does not "
                        "ask for those details again. The verdicts and the judges' reasoning are written onto "
                        "the turn's MLflow trace.",
                "facts": ["Checks: relevance_to_query, safety, no_repeat_questions",
                          f"Custom judge model {evals.JUDGE_MODEL}",
                          f"Stored in {s.catalog}.{s.schema}.agent_otel_annotations"],
                "url": self._ws(f"/explore/data/{s.catalog}/{s.schema}/agent_otel_annotations"),
                "link_label": "Open the judge results table",
            })
            resources.append({
                "id": "evaluation", "group": "Quality", "kind": "MLflow evaluation runs",
                "name": "Returning-shopper evaluation",
                "what": "The same set of returning-shopper questions, run with memory on and with memory off "
                        "and scored by MLflow judges. Each run keeps every answer, its trace and the judge's "
                        "reasoning, so the two can be compared row by row.",
                "facts": ["Run with scripts/run_evaluation.py", "Runs are logged to the same experiment as the traces"],
                "url": self._ws(f"/ml/experiments/{s.experiment_id}/evaluation-runs"),
                "link_label": "Open the evaluation runs",
            })

        payload = {
            "workspace_host": self.host,
            "workspace_id": info["workspace_id"],
            "resources": [r for r in resources if r],
            "counts": counts,
            "pipeline": {"id": pid, "policy": policy, "runs": runs, "job": job},
            "catalogue": {"source": self.catalogue.source, "rows": len(self.catalogue.rows),
                          "error": self.catalogue.error},
            "generated_at": live["at"],
        }
        return payload


def _n(value: Any) -> str:
    return "n/a" if value is None else f"{value:,}"


def _plural(value: Any, singular: str, plural: str | None = None) -> str:
    if value is None:
        return f"n/a {plural or singular + 's'}"
    return f"{value:,} {singular if value == 1 else (plural or singular + 's')}"
