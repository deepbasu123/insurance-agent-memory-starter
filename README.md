# Insurance Agent Memory

A synthetic insurance comparison demo on Databricks. Maya shares her car-cover details, returns after coffee in a **new chat**, then comes back later for home insurance. Managed memory carries relevant details across the three conversations. The UI shows model choice, tool activity, saved memory and links to workspace resources.

This is a starter for a controlled evaluation, not a production insurance service. All shoppers, conversations, providers, products and prices are fictional. No customer configuration, recorded conversations or credentials are included.

## Before starting

- An AWS Databricks workspace with Databricks Apps and the required serverless features available. The app uses **Unity Gateway model services**, managed Agent Memory, Agent Sessions and memory pipelines.
- A workspace admin must enable **Agent Memory Sessions** in **Previews**. These memory features are **Beta**. Confirm workspace/region availability and approval before deploying.
- An existing Unity Catalog catalog and an existing **serverless SQL warehouse**. Use a fresh schema and app name for this demo.
- At least one **tool-calling chat model service** available in your workspace, and a model for memory distillation. They can be the same. Supply full Unity Gateway names (`catalog.schema.model-name`); a serving endpoint name is a different interface. The starter does not assume particular models exist.
- Permission to create/manage an app; create a schema/table in the selected catalog; grant the app service principal access to those objects; use/bind the warehouse; and grant model-service execution and, for custom services, parent catalog/schema access. Ask an administrator to perform setup if needed.
- Git, Databricks CLI, **Python 3.10+** (3.11 recommended), and **Node.js 24 LTS** with npm. Node 22.13+ also meets the current frontend dependency requirements.

The app creates managed stores on Lakebase and a manual memory pipeline at first start. Those services incur workspace usage charges, as do Apps, SQL and model calls. Liam's synthetic history is seeded and a pipeline run starts on first boot. Optional model judges are off by default.

## Set up in your workspace

```bash
git clone https://github.com/deepbasu123/insurance-agent-memory-starter.git
cd insurance-agent-memory-starter
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r app/requirements.txt
databricks auth login --host https://YOUR_WORKSPACE_HOST --profile YOUR_PROFILE
```

Choose values available in your workspace. The catalog and warehouse must already exist. Run this first to print an **offline plan**:

```bash
python scripts/setup.py \
  --profile YOUR_PROFILE \
  --catalog YOUR_CATALOG \
  --schema insurance_memory_demo \
  --warehouse-id YOUR_WAREHOUSE_ID \
  --chat-model MODEL_CATALOG.MODEL_SCHEMA.CHAT_MODEL \
  --dreamer-model MODEL_CATALOG.MODEL_SCHEMA.DREAMER_MODEL \
  --app-name insurance-agent-memory \
  --workspace-dir /Workspace/Shared/insurance-agent-memory
```

Run the same command with **`--check`** appended for read-only checks of authentication, catalog access, serverless warehouse, managed-store API availability and local dependencies. It does not call a model or verify the future app identity's permissions.

Run it again with **`--apply`** appended to build and deploy. This command:

1. Installs frontend packages with `npm ci` and builds the UI.
2. Creates the app and binds the existing warehouse and selected model services. It creates a dedicated schema and synthetic `products` table and grants the app access.
3. Uploads only deployable source and freshly built assets to the workspace path and deploys the app.
4. Writes the resulting app URL and deployment details to ignored `deployment.local.json`.

Open the returned app URL, sign in through Databricks, and wait for the managed stores to become ready. Check the app's logs and `/api/health` if setup reports an error. An app deployment succeeding does not prove that memory startup or model access succeeded.

Built-in `system.ai` services have default EXECUTE access for account users unless governance has restricted it. The script binds each selected service to the app but leaves `system.ai` parent privileges to the metastore administrator. Custom service parent privileges are explicitly granted during setup.

The script refuses an existing app or schema unless **`--update-existing`** is supplied. Use that flag only to rerun/update your own demo. It refuses a `products` table without its demo marker property and never replaces an existing products table. An interrupted setup may leave resources behind; inspect them before rerunning. Prefer a new workspace source directory for each separate demo because files in that path are overwritten on upload.

Useful options:

| Option | Purpose |
| --- | --- |
| `--extra-chat-model CATALOG.SCHEMA.MODEL` | Add another model to the main chat picker; repeat up to five times. |
| `--presenter USER_EMAIL` | Optionally grant that user WRITE on both synthetic stores for inspection/local development. |
| `--experiment-id ID` | Bind an existing MLflow experiment with CAN_EDIT for optional traces. |
| `--enable-evaluation` | Enable per-turn model judges; requires `--experiment-id` and adds model usage. |

The setup command creates resources; it does not delete them. It does not publish or make the deployed app anonymous. Share app access using your workspace's normal Databricks Apps permissions.

## Try the story

1. Select Maya and start the guided demo. She shares details for car insurance; inspect the memory tool writes.
2. Continue after the coffee break. A new conversation is clearly marked and the earlier chat collapses. The assistant can recall saved details.
3. Continue to another new conversation for home insurance. Check that general details carry forward, while missing home-cover details are requested. A car-cover budget is not automatically a home-cover budget.

The answers and tool choices are generated by your selected model, so wording and recall may vary. Check the saved memory panel and tool results rather than expecting a fixed transcript. The background pipeline card is hidden; the pipeline itself still exists and processes the seeded history. **Reset demo** deletes the selected synthetic shopper's stored conversations and memory.

## Architecture and boundaries

```mermaid
flowchart LR
  U[Signed-in demo viewer] --> A[Databricks App: React + FastAPI]
  A --> G[Unity Gateway model services]
  A --> S[Managed session store: conversation steps]
  A --> M[Managed memory store: reusable facts]
  A --> Q[SQL warehouse + Unity Catalog products]
  S --> P[Memory pipeline: serverless job]
  P --> G
  P --> M
  A -. optional .-> T[MLflow traces and assessments]
```

The app service principal owns the stores and pipeline. Pipelines run as their creator and need access to both stores and their distillation model. Managed stores handle the backing Lakebase storage. The app uses store APIs for memory; optional direct database inspection is disabled because it depends on Beta storage details.

The product table is synthetic. While its warehouse read is loading or unavailable, the app uses a bundled copy of the same synthetic catalogue and identifies that source. Memory and model responses always use the configured Databricks services; there is no offline response simulator.

**A store is a security boundary.** `actor_id` filters data but does not enforce user isolation. This demo deliberately shares Maya/Liam and their reset controls among authorized app viewers. Before using real data, add authenticated shopper identity, authorization, tenant isolation, consent, retention/deletion policy and operational monitoring. Do not enter personal, payment or confidential information into the demo.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Store API unavailable or startup fails | Beta enabled by admin, workspace availability, package versions, app service principal permissions and logs. |
| Model denied or missing | The model exists, supports tool calling, and the app resource has **Can execute**. Verify USE CATALOG and USE SCHEMA on its parent objects. |
| Setup cannot grant parent model privileges | Have a catalog/schema owner or admin perform the required grants. For built-in model services, confirm the workspace's effective privileges. |
| Catalogue uses bundled copy | Warehouse CAN_USE binding, catalog/schema grants and SELECT on the products table. |
| Traces/evaluations unavailable | Optional experiment configured, app CAN_EDIT, supported MLflow/judge packages and judge-model access. |
| Frontend installation fails | Use Node 24 LTS, public npm access and the committed lockfile. Package availability must be verified in your network. |

## Local development and checks

Deploy once so the app identity creates the stores. For local API development, copy `.env.example` to `.env`, fill in your values and grant your developer identity WRITE on both stores. The app can grant an explicitly supplied `--presenter` at startup. Export the file in a trusted shell; it is not loaded automatically.

```bash
set -a
source .env
set +a
python app/main.py
```

The backend listens on port 8000. Build the frontend with `npm ci` and `npm run build` from `frontend/`; it writes ignored `app/static/`. For Vite development, `npm run dev` proxies `/api` to port 8000.

Offline checks (no workspace required):

```bash
python -m unittest discover -s tests -v
python -m compileall -q app scripts
cd frontend
npm ci
npm run build
```

Python dependencies are pinned to the source demo's installed versions. Public package downloads and a fresh deployment must be validated in your network/workspace; local verification of this starter does not constitute verification of a new remote environment. No Databricks account or workspace is included.

## Clean up

Use the Databricks UI/admin APIs to remove the dedicated app, memory pipeline, memory/session stores and demo schema when finished. Managed backing storage can outlive the app, so removing only the app is not sufficient. Review Lakebase resources and any optional MLflow experiment with an admin. The setup script reuses an existing warehouse and model services; keep shared resources in place.

## Official references

- [Agent memory, Beta requirements and SDK](https://docs.databricks.com/aws/en/agents/agent-memory/managed-memory)
- [Agent sessions](https://docs.databricks.com/aws/en/agents/agent-memory/managed-sessions)
- [Memory pipelines and execution identity](https://docs.databricks.com/aws/en/agents/agent-memory/memory-pipelines)
- [Store permissions and security boundary](https://docs.databricks.com/aws/en/agents/agent-memory/store-permissions)
- [Databricks Apps resource permissions](https://docs.databricks.com/aws/en/dev-tools/databricks-apps/resources)
- [Unity Gateway model services](https://docs.databricks.com/aws/en/ai-gateway/model-services/)

This sample is provided as-is. Databricks names and marks belong to their respective owner; this repository is not an official Databricks product distribution.
