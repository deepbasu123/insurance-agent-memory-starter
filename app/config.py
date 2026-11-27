"""Runtime configuration for the Insurance Memory agent memory demo."""
from __future__ import annotations

import os
import json
from dataclasses import dataclass, field


def _env(name: str, default: str | None = None) -> str | None:
    value = os.getenv(name)
    return value if value not in (None, "") else default


@dataclass(frozen=True)
class Settings:
    app_name: str = field(default_factory=lambda: _env("DATABRICKS_APP_NAME", "insurance-agent-memory"))
    memory_store: str = field(default_factory=lambda: _env("DEMO_MEMORY_STORE", "insurance-agent-memory"))
    session_store: str = field(default_factory=lambda: _env("DEMO_SESSION_STORE", "insurance-agent-sessions"))
    chat_model: str = field(default_factory=lambda: _env("DEMO_CHAT_MODEL", ""))
    dreamer_model: str = field(default_factory=lambda: _env("DEMO_DREAMER_MODEL", ""))
    warehouse_id: str | None = field(default_factory=lambda: _env("DATABRICKS_WAREHOUSE_ID"))
    catalog: str = field(default_factory=lambda: _env("DEMO_CATALOG", "demo_catalog"))
    schema: str = field(default_factory=lambda: _env("DEMO_SCHEMA", "demo_agent_memory"))
    presenter: str | None = field(default_factory=lambda: _env("DEMO_PRESENTER"))
    experiment_id: str | None = field(default_factory=lambda: _env("MLFLOW_EXPERIMENT_ID"))
    source_path: str | None = field(default_factory=lambda: _env("DEMO_SOURCE_PATH"))
    # Which Insurance Memory site the shopper-facing page follows by default: "uk" or "au".
    site: str = field(default_factory=lambda: (_env("DEMO_SITE", "au") or "au").lower())
    # Local development: run as the developer's CLI profile instead of the app identity.
    profile: str | None = field(default_factory=lambda: _env("DATABRICKS_CONFIG_PROFILE"))
    local_viewer: str | None = field(default_factory=lambda: _env("DEMO_LOCAL_VIEWER"))

    def __post_init__(self) -> None:
        import re
        for name in (self.catalog, self.schema):
            if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
                raise ValueError("Catalog and schema must be simple SQL identifiers")
        if not self.chat_model or not self.dreamer_model:
            raise ValueError("Set DEMO_CHAT_MODEL and DEMO_DREAMER_MODEL to models available in your workspace")

    @property
    def is_app(self) -> bool:
        return bool(os.getenv("DATABRICKS_APP_PORT")) and not self.profile

    @property
    def products_table(self) -> str:
        return f"{self.catalog}.{self.schema}.products"


# JSON array of model IDs or objects {id,label,vendor}; values must exist in this workspace.
def model_choices() -> list[dict]:
    raw = os.getenv("DEMO_MODELS_JSON")
    values = json.loads(raw) if raw else [os.getenv("DEMO_CHAT_MODEL", "")]
    choices = [{"id": value, "label": value, "vendor": "Workspace"} if isinstance(value, str) else value
               for value in values]
    return [value for value in choices if value.get("id")]

MODEL_CHOICES = model_choices()

DREAMER_INSTRUCTIONS = (
    "Shopper memory for an insurance comparison assistant (synthetic demo data). "
    "Keep durable facts the assistant can reuse in later conversations: where the shopper lives, "
    "vehicles and property, household members who affect cover, policy renewal dates, cover "
    "preferences per product type (cover type, budget, excess, must-have features), and contact "
    "and presentation preferences. "
    "When a newer conversation contradicts an older fact, keep only the newer fact. You may add one "
    "short line starting with 'Previously:' when the history is useful, such as a previous suburb or "
    "vehicle. "
    "Write plain current facts, one per line, that a person can read at a glance. Never mention "
    "edits, versions, conversations, sessions, sources or processing timestamps, and never explain "
    "how a conflict was resolved. Use only dates the shopper stated. Use commas or brackets, never "
    "long dashes. "
    "Record only what the shopper said. Do not infer, generalise or add details they did not state. "
    "Skip product prices, quotes, search results and anything the assistant said that the shopper "
    "did not confirm. Never store payment details or secrets. "
    "Organise entries by topic under /profile/ (location, household, vehicle, property), "
    "/car-insurance/, /home-insurance/, /health-insurance/, /energy/ and /contact-preferences.md."
)

PERSONAS = [
    {
        "id": "maya",
        "name": "Maya Thompson",
        "initials": "MT",
        "actor_id": "insurance-shopper-maya-thompson",
        "tagline": "First-time visitor. The assistant knows nothing about her yet.",
        "location": "Paddington, Brisbane QLD",
        "kind": "live",
    },
    {
        "id": "liam",
        "name": "Liam Nguyen",
        "initials": "LN",
        "actor_id": "insurance-shopper-liam-nguyen",
        "tagline": "Seven past conversations. His memory was built entirely by the background pipeline.",
        "location": "New Farm, Brisbane QLD",
        "kind": "history",
    },
]


def persona(persona_id: str) -> dict:
    for p in PERSONAS:
        if p["id"] == persona_id:
            return p
    raise KeyError(persona_id)
