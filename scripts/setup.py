"""Plan, check, or deploy a dedicated demo using an explicit Databricks profile.

The default is an offline plan. --check performs read-only workspace checks.
Only --apply creates or changes resources. No customer data is read or copied.
"""
from __future__ import annotations

import argparse
import importlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from catalogue_data import COLUMNS, build_rows


def identifier(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", value):
        raise argparse.ArgumentTypeError("Use letters, digits and underscores, starting with a letter or underscore")
    return value


def model_name(value: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z0-9_-]+", value):
        raise argparse.ArgumentTypeError("Expected a Unity Gateway model service: catalog.schema.model-name")
    return value


def arguments(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--profile", required=True, help="Named Databricks CLI profile")
    p.add_argument("--app-name", default="insurance-agent-memory")
    p.add_argument("--catalog", required=True, type=identifier, help="Existing Unity Catalog catalog")
    p.add_argument("--schema", required=True, type=identifier, help="Dedicated demo schema")
    p.add_argument("--warehouse-id", required=True, help="Existing serverless SQL warehouse ID")
    p.add_argument("--chat-model", required=True, type=model_name)
    p.add_argument("--dreamer-model", required=True, type=model_name)
    p.add_argument("--extra-chat-model", action="append", default=[], type=model_name,
                   help="Another model for the picker; repeat for more choices")
    p.add_argument("--workspace-dir", default="/Workspace/Shared/insurance-agent-memory")
    p.add_argument("--presenter", help="Optional user email granted WRITE on both synthetic demo stores")
    p.add_argument("--experiment-id", help="Optional existing MLflow experiment; grants app CAN_EDIT")
    p.add_argument("--enable-evaluation", action="store_true", help="Enable model judges; requires --experiment-id")
    p.add_argument("--update-existing", action="store_true", help="Explicitly reuse this demo's app/schema")
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Read-only checks; no deployment")
    mode.add_argument("--apply", action="store_true", help="Build frontend and deploy resources")
    a = p.parse_args(argv)
    if not re.fullmatch(r"[a-z][a-z0-9-]{1,60}[a-z0-9]", a.app_name):
        p.error("--app-name must be 3-62 lowercase letters, digits or hyphens")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", a.warehouse_id):
        p.error("--warehouse-id must contain letters, digits, underscores or hyphens")
    if not a.workspace_dir.startswith("/Workspace/") or any(x in a.workspace_dir.split("/") for x in ("..", ".")):
        p.error("--workspace-dir must be an absolute /Workspace/ path without traversal")
    if a.enable_evaluation and not a.experiment_id:
        p.error("--enable-evaluation requires --experiment-id")
    if a.experiment_id and not a.experiment_id.isdigit():
        p.error("--experiment-id must be numeric")
    if len(a.extra_chat_model) > 5:
        p.error("At most five additional chat models are supported")
    return a


def models(a) -> list[str]:
    return list(dict.fromkeys([a.chat_model, *a.extra_chat_model, a.dreamer_model]))


def plan(a) -> dict:
    return {
        "mode": "apply" if a.apply else "check" if a.check else "offline plan",
        "profile": a.profile, "app": a.app_name, "workspace_source": a.workspace_dir.rstrip("/") + "/app",
        "products_table": f"{a.catalog}.{a.schema}.products", "warehouse": a.warehouse_id,
        "chat_models": list(dict.fromkeys([a.chat_model, *a.extra_chat_model])),
        "dreamer_model": a.dreamer_model,
        "stores_created_at_app_start": [a.app_name + "-memory", a.app_name + "-sessions"],
        "changes_on_apply": ["build frontend with npm ci and npm run build",
                             "create app and bind existing warehouse + model services",
                             "create dedicated demo schema and synthetic products table",
                             "grant app access to catalog/schema/products and model parent schemas",
                             "upload app source and deploy; startup creates managed stores/pipeline"],
        "reuse_existing": a.update_existing,
        "note": "Beta features, model access, serverless and Lakebase availability must be enabled by your admin.",
    }


def lit(value) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def run_sql(w, warehouse_id: str, statement: str) -> list[list]:
    from databricks.sdk.service.sql import Disposition, Format, StatementState
    response = w.statement_execution.execute_statement(
        warehouse_id=warehouse_id, statement=statement, wait_timeout="50s",
        disposition=Disposition.INLINE, format=Format.JSON_ARRAY)
    deadline = time.monotonic() + 300
    while response.status.state in (StatementState.PENDING, StatementState.RUNNING):
        if time.monotonic() > deadline:
            w.statement_execution.cancel_execution(response.statement_id)
            raise RuntimeError("SQL did not finish within five minutes; statement cancelled")
        time.sleep(2)
        response = w.statement_execution.get_statement(response.statement_id)
    if response.status.state != StatementState.SUCCEEDED:
        raise RuntimeError(f"SQL failed: {response.status.error}")
    return (response.result.data_array or []) if response.result else []


def optional_get(fn):
    from databricks.sdk.errors import NotFound
    try:
        return fn()
    except NotFound:
        return None


def check(a):
    for module in ("databricks.sdk", "databricks_agentkit", "fastapi", "uvicorn", "mlflow"):
        try:
            importlib.import_module(module)
        except ImportError as exc:
            raise RuntimeError("Install dependencies first: python -m pip install -r app/requirements.txt") from exc
    from databricks.sdk import WorkspaceClient
    from databricks_agentkit import AgentKitClient
    w = WorkspaceClient(profile=a.profile)
    w.current_user.me()
    warehouse = w.warehouses.get(a.warehouse_id)
    if not warehouse.enable_serverless_compute:
        raise RuntimeError("Choose an existing serverless SQL warehouse")
    w.catalogs.get(a.catalog)
    # List calls check API availability without provisioning Lakebase or writing data.
    kit = AgentKitClient(w)
    next(iter(kit.memory_stores.list()), None)
    next(iter(kit.session_stores.list()), None)
    existing_app = optional_get(lambda: w.apps.get(a.app_name))
    existing_schema = optional_get(lambda: w.schemas.get(f"{a.catalog}.{a.schema}"))
    if (existing_app or existing_schema) and not a.update_existing:
        raise RuntimeError("App or schema exists. Choose fresh names, or explicitly pass --update-existing for this demo.")
    if existing_app and existing_app.description != "Insurance memory starter; synthetic demo data only":
        raise RuntimeError("Existing app is not marked as this starter; choose a fresh app name")
    table = optional_get(lambda: w.tables.get(f"{a.catalog}.{a.schema}.products")) if existing_schema else None
    if table and (table.properties or {}).get("insurance_memory_starter") != a.app_name:
        raise RuntimeError("Existing products table was not created for this demo; choose a fresh schema")
    if not shutil.which("npm"):
        raise RuntimeError("Install Node.js 22.13+ (including npm) before applying")
    node = subprocess.run(["node", "--version"], check=True, capture_output=True, text=True).stdout.strip()
    major, minor = [int(v) for v in node.lstrip("v").split(".")[:2]]
    if major < 22 or (major == 22 and minor < 13):
        raise RuntimeError("Use Node.js 22.13+ for the Vite build")
    print("Read-only checks passed: profile, catalog, serverless warehouse, managed-store APIs, local dependencies.")
    print("Model availability, app identity grants and Beta creation permissions are verified on deployment/startup.")
    return w, existing_app, table


def manifest(a) -> str:
    env = {
        "DATABRICKS_APP_NAME": a.app_name,
        "DEMO_MEMORY_STORE": a.app_name + "-memory", "DEMO_SESSION_STORE": a.app_name + "-sessions",
        "DEMO_CHAT_MODEL": a.chat_model, "DEMO_DREAMER_MODEL": a.dreamer_model,
        "DEMO_MODELS_JSON": json.dumps(list(dict.fromkeys([a.chat_model, *a.extra_chat_model]))),
        "DEMO_CATALOG": a.catalog, "DEMO_SCHEMA": a.schema, "DEMO_SITE": "au",
        "DEMO_SOURCE_PATH": a.workspace_dir.rstrip("/") + "/app",
        "DEMO_EVALUATE": "1" if a.enable_evaluation else "0",
        "DEMO_INSPECT_LAKEBASE": "0", "MLFLOW_DISABLE_AGENT_HINT": "1",
    }
    if a.presenter:
        env["DEMO_PRESENTER"] = a.presenter
    if a.experiment_id:
        env.update(MLFLOW_EXPERIMENT_ID=a.experiment_id, MLFLOW_TRACKING_URI="databricks")
    # JSON strings are valid quoted YAML scalars; no YAML dependency or interpolation is needed.
    lines = ["command:", "  - python", "  - main.py", "env:",
             "  - name: DATABRICKS_WAREHOUSE_ID", "    valueFrom: sql-warehouse"]
    for key, value in env.items():
        lines.extend(["  - name: " + key, "    value: " + json.dumps(value)])
    return "\n".join(lines) + "\n"


def apply(a, w, existing_app, existing_table):
    from databricks.sdk.service.apps import App, AppDeployment, AppResource
    from databricks.sdk.service.workspace import ImportFormat
    subprocess.run(["npm", "ci"], cwd=ROOT / "frontend", check=True)
    subprocess.run(["npm", "run", "build"], cwd=ROOT / "frontend", check=True)
    resources = [{"name": "sql-warehouse", "sql_warehouse": {"id": a.warehouse_id, "permission": "CAN_USE"}}]
    for i, model in enumerate(models(a), 1):
        resources.append({"name": f"model-{i}", "uc_securable": {
            "securable_full_name": model, "securable_type": "MODEL_SERVICE", "permission": "EXECUTE"}})
    if a.experiment_id:
        resources.append({"name": "trace-experiment", "experiment": {
            "experiment_id": a.experiment_id, "permission": "CAN_EDIT"}})
    if existing_app:
        names = {r["name"] for r in resources}
        resources = [r.as_dict() for r in (existing_app.resources or []) if r.name not in names] + resources
        app = w.api_client.do("PATCH", f"/api/2.0/apps/{a.app_name}",
                              body={"name": a.app_name, "resources": resources})
    else:
        app = w.apps.create(App(name=a.app_name, description="Insurance memory starter; synthetic demo data only",
                               resources=[AppResource.from_dict(r) for r in resources])).result().as_dict()
    principal = app["service_principal_client_id"]
    target = f"{a.catalog}.{a.schema}"
    run_sql(w, a.warehouse_id, f"CREATE SCHEMA IF NOT EXISTS {target} COMMENT 'Insurance memory starter. Synthetic data only.'")
    if not existing_table:
        cols = ",\n".join(f"{name} {dtype} COMMENT {lit(comment)}" for name, dtype, comment in COLUMNS)
        run_sql(w, a.warehouse_id, f"CREATE TABLE {target}.products ({cols}) "
                f"TBLPROPERTIES ('insurance_memory_starter'={lit(a.app_name)})")
        names = [c[0] for c in COLUMNS]
        values = ",\n".join("(" + ",".join(lit(row[n]) for n in names) + ")" for row in build_rows())
        run_sql(w, a.warehouse_id, f"INSERT INTO {target}.products ({','.join(names)}) VALUES {values}")
    for sql in [f"GRANT USE CATALOG ON CATALOG {a.catalog} TO `{principal}`",
                f"GRANT USE SCHEMA ON SCHEMA {target} TO `{principal}`",
                f"GRANT SELECT ON TABLE {target}.products TO `{principal}`"]:
        run_sql(w, a.warehouse_id, sql)
    for model in models(a):
        catalog, schema, _ = model.split(".")
        if (catalog, schema) == ("system", "ai"):
            continue  # Built-in model privileges are managed by the metastore admin.
        for sql in [f"GRANT USE CATALOG ON CATALOG `{catalog}` TO `{principal}`",
                    f"GRANT USE SCHEMA ON SCHEMA `{catalog}`.`{schema}` TO `{principal}`"]:
            run_sql(w, a.warehouse_id, sql)
    # Upload only the deployable backend source and the freshly built frontend.
    staging = ROOT / ".deploy" / a.app_name
    if staging.exists():
        shutil.rmtree(staging)
    shutil.copytree(ROOT / "app", staging,
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc", "app.yaml", ".env*"))
    (staging / "app.yaml").write_text(manifest(a))
    remote = a.workspace_dir.rstrip("/") + "/app"
    for path in sorted(staging.rglob("*")):
        if path.is_file():
            relative = path.relative_to(staging).as_posix()
            w.workspace.mkdirs(str(pathlib.PurePosixPath(remote) / pathlib.PurePosixPath(relative).parent))
            w.workspace.upload(remote + "/" + relative, path.read_bytes(), format=ImportFormat.AUTO, overwrite=True)
    deployment = w.apps.deploy(a.app_name, AppDeployment(source_code_path=remote)).result()
    out = {"app_name": a.app_name, "workspace_host": w.config.host, "app_url": app.get("url"),
           "app_service_principal": principal, "source": remote, "deployment": deployment.as_dict()}
    (ROOT / "deployment.local.json").write_text(json.dumps(out, indent=2, default=str) + "\n")
    print(json.dumps(out, indent=2, default=str))
    print("Open the app and check readiness. The app identity creates the managed stores and pipeline on first start.")


def main(argv=None):
    a = arguments(argv)
    print(json.dumps(plan(a), indent=2))
    if not (a.check or a.apply):
        print("Offline plan only. Add --check for read-only checks; add --apply to build and deploy.")
        return
    w, existing_app, existing_table = check(a)
    if a.apply:
        apply(a, w, existing_app, existing_table)


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.CalledProcessError) as exc:
        print(f"Setup stopped: {exc}", file=sys.stderr)
        sys.exit(1)
