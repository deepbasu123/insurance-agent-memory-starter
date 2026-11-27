"""Product catalogue: read from the Unity Catalog table through the SQL warehouse.

The governed table is the source of truth. If the warehouse cannot be reached,
the app falls back to the bundled copy of the same synthetic rows and reports
that honestly through `source`.
"""
from __future__ import annotations

import json
import logging
import pathlib
import threading
import time

from databricks.sdk import WorkspaceClient
from databricks.sdk.service.sql import Disposition, Format, StatementState

from config import Settings

log = logging.getLogger("insurance.catalogue")

_BOOL = {"roadside", "hire_car", "agreed_value", "choice_of_repairer", "ev_cover",
         "flood_cover", "accidental_damage", "portable_contents"}
_INT = {"excess", "new_for_old_years"}
_FLOAT = {"monthly_premium", "rating"}

FEATURES = {
    "car": ["roadside", "hire_car", "agreed_value", "choice_of_repairer", "ev_cover"],
    "home": ["flood_cover", "accidental_damage", "portable_contents"],
}
COVER_TYPES = {
    "car": ["Comprehensive", "Third Party Fire and Theft", "Third Party Property"],
    "home": ["Home and Contents", "Home Only", "Contents Only"],
}
STATES = ["QLD", "NSW", "VIC", "SA", "WA", "TAS", "NT", "ACT"]
EXCESSES = [500, 750, 1000, 1500]


class Catalogue:
    def __init__(self, w: WorkspaceClient, settings: Settings):
        self.w = w
        self.settings = settings
        # Start with the bundled copy of the same synthetic rows, so a search never waits for a
        # cold SQL warehouse. `load` swaps in the governed table as soon as it has been read.
        self.rows: list[dict] = json.loads((pathlib.Path(__file__).parent / "data" / "products.json").read_text())
        self.source = "bundled_copy_loading"
        self.loaded_at: float | None = None
        self.error: str | None = None
        self._lock = threading.Lock()

    def load(self, force: bool = False, attempts: int = 10) -> None:
        """Read the products table from Unity Catalog, retrying while a cold warehouse starts.

        Searches keep working from the bundled copy in the meantime.
        """
        if not self._lock.acquire(blocking=False):
            return  # another thread is already loading
        try:
            if not force and self.source == "unity_catalog":
                return
            for attempt in range(1, attempts + 1):
                try:
                    rows = self._from_unity_catalog()
                    self.rows, self.source, self.error = rows, "unity_catalog", None
                    self.loaded_at = time.time()
                    log.info("catalogue: %s rows read from %s", len(rows), self.settings.products_table)
                    return
                except Exception as exc:  # noqa: BLE001 - keep the bundled copy, but say so
                    self.error = f"{type(exc).__name__}: {exc}"
                    last = attempt == attempts
                    self.source = "bundled_copy" if last else "bundled_copy_loading"
                    log.warning("catalogue: Unity Catalog read attempt %s of %s failed%s: %s", attempt, attempts,
                                ", using the bundled copy" if last else ", retrying", self.error)
                    if not last:
                        time.sleep(15)
            self.loaded_at = time.time()
        finally:
            self._lock.release()

    def load_in_background(self) -> None:
        """Start a load unless the table is already in use or a load is running."""
        if self.source != "unity_catalog" and not self._lock.locked():
            threading.Thread(target=self.load, daemon=True).start()

    def _from_unity_catalog(self) -> list[dict]:
        if not self.settings.warehouse_id:
            raise RuntimeError("No SQL warehouse is configured")
        resp = self.w.statement_execution.execute_statement(
            warehouse_id=self.settings.warehouse_id,
            statement=f"SELECT * FROM {self.settings.products_table}",
            wait_timeout="50s", disposition=Disposition.INLINE, format=Format.JSON_ARRAY,
        )
        deadline = time.time() + 90
        while resp.status.state in (StatementState.PENDING, StatementState.RUNNING) and time.time() < deadline:
            time.sleep(1.5)
            resp = self.w.statement_execution.get_statement(resp.statement_id)
        if resp.status.state != StatementState.SUCCEEDED:
            message = resp.status.error.message if resp.status.error else resp.status.state
            if resp.status.state in (StatementState.PENDING, StatementState.RUNNING):
                try:  # do not leave a queued statement behind before the next attempt
                    self.w.statement_execution.cancel_execution(resp.statement_id)
                except Exception:  # noqa: BLE001
                    pass
            raise RuntimeError(f"Statement did not succeed: {message}")
        names = [c.name for c in resp.manifest.schema.columns]
        rows = []
        for raw in (resp.result.data_array or []):
            row = dict(zip(names, raw))
            # The Statement Execution API returns every cell as a string.
            for key in _BOOL:
                row[key] = str(row.get(key)).lower() == "true"
            for key in _INT:
                row[key] = int(float(row[key])) if row.get(key) is not None else None
            for key in _FLOAT:
                row[key] = float(row[key]) if row.get(key) is not None else None
            rows.append(row)
        if not rows:
            raise RuntimeError("The products table is empty")
        return rows

    def search(self, vertical: str, state: str | None = None, cover_type: str | None = None,
               max_monthly: float | None = None, excess: int | None = None,
               must_have: list[str] | None = None, limit: int = 6) -> dict:
        vertical = (vertical or "").lower()
        if vertical not in FEATURES:
            return {"error": f"Unknown vertical '{vertical}'. Use one of: {', '.join(FEATURES)}."}
        applied = {"vertical": vertical}
        rows = [r for r in self.rows if r["vertical"] == vertical]
        if state:
            state = state.upper()
            applied["state"] = state
            rows = [r for r in rows if state in r["states"].split(",")]
        if cover_type:
            wanted = cover_type.lower().replace("&", "and")
            matches = [c for c in COVER_TYPES[vertical] if c.lower() == wanted] or \
                      [c for c in COVER_TYPES[vertical] if wanted in c.lower()]
            if matches:
                applied["cover_type"] = matches[0]
                rows = [r for r in rows if r["cover_type"] == matches[0]]
        try:
            excess = int(float(excess)) if excess is not None else None
        except (TypeError, ValueError):
            excess = None
        if excess is None:
            excess = 750
            applied["excess"] = "750 (default, none given)"
        else:
            excess = min(EXCESSES, key=lambda e: abs(e - excess))
            applied["excess"] = excess
        rows = [r for r in rows if r["excess"] == excess]
        if isinstance(must_have, str):
            must_have = [part.strip() for part in must_have.split(",")]
        features = [f for f in (must_have or []) if f in FEATURES[vertical]]
        if features:
            applied["must_have"] = features
            rows = [r for r in rows if all(r.get(f) for f in features)]
        total_before_budget = len(rows)
        try:
            max_monthly = float(max_monthly) if max_monthly is not None else None
        except (TypeError, ValueError):
            max_monthly = None
        if max_monthly is not None:
            applied["max_monthly"] = max_monthly
            rows = [r for r in rows if r["monthly_premium"] <= max_monthly]
        rows = sorted(rows, key=lambda r: r["monthly_premium"])
        keep = ["product_id", "provider", "product_name", "cover_type", "excess", "monthly_premium",
                "rating", "summary"] + FEATURES[vertical]
        return {
            "filters_applied": applied,
            "match_count": len(rows),
            "over_budget_count": total_before_budget - len(rows) if max_monthly is not None else 0,
            "products": [{k: r[k] for k in keep} for r in rows[:limit]],
            "currency": "AUD per month",
            "note": "Fictional providers and illustrative prices.",
        }


PRODUCT_TOOL = {
    "type": "function",
    "function": {
        "name": "search_products",
        "description": (
            "Search the Insurance Memory demo catalogue (fictional providers, illustrative AUD monthly prices). "
            "Returns matching products sorted by price. Only use details the shopper has given or that are in memory."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "vertical": {"type": "string", "enum": ["car", "home"],
                             "description": "car = car insurance, home = home and contents insurance"},
                "state": {"type": "string", "enum": STATES, "description": "Australian state the shopper lives in"},
                "cover_type": {"type": "string", "description": (
                    "car: Comprehensive | Third Party Fire and Theft | Third Party Property. "
                    "home: Home and Contents | Home Only | Contents Only")},
                "max_monthly": {"type": "number", "description": "Budget ceiling in AUD per month"},
                "excess": {"type": "integer",
                           "description": "Preferred basic excess in AUD. One of 500, 750, 1000 or 1500"},
                "must_have": {"type": "array", "items": {"type": "string", "enum": sorted(
                    set(FEATURES["car"]) | set(FEATURES["home"]))},
                    "description": "Features every result must include"},
            },
            "required": ["vertical"],
        },
    },
}
