"""FastAPI application for HP LubePulse — HPCL Lubricants Track #6 working prototype."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.catalog import DISTRICT_MAP, PLANT_MAP, SKU_MAP, catalog_summary
from backend.copilot import WorkshopCopilotState
from backend.forecasting import SCENARIO_DEFINITIONS
from backend.impact import national_stake, pilot_impact
from backend.bootstrap import load_engine
from backend.micro_market import compute_micro_market_opportunities
from backend.store import Store

# ---------------------------------------------------------------------------
# Engine + state
# ---------------------------------------------------------------------------
forecast_engine, intel, ENGINE_SOURCE = load_engine()  # pre-trained artefact when available
_twin_cache: dict = {}
store = Store()
copilot_state = WorkshopCopilotState()


def _hydrate_state_from_store() -> None:
    """Merge persisted orders/transfers over the seeded demo state so actions survive restarts."""
    persisted_orders = store.load_orders()
    persisted_ids = {o["order_id"] for o in persisted_orders}
    seeded = [o for o in copilot_state.restock_orders if o["order_id"] not in persisted_ids]
    copilot_state.restock_orders = persisted_orders + seeded
    persisted_transfers = store.load_transfers()
    copilot_state.approved_transfers = persisted_transfers + [
        t for t in copilot_state.approved_transfers
        if t["transfer_id"] not in {p["transfer_id"] for p in persisted_transfers}
    ]


_hydrate_state_from_store()


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Warm the forecast cache for every scenario so the UI never waits on first load.
    for sc in SCENARIO_DEFINITIONS:
        forecast_engine.forecast_all(horizon_weeks=6, scenario=sc)
    intel.backtest()
    intel.global_importance()
    yield


app = FastAPI(
    title="HP LubePulse API",
    description="Predictive SKU demand sensing, micro-market discovery and connected workshop copilot for HPCL Lubricants.",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:8000", "http://localhost:8000"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Validation helpers
# ---------------------------------------------------------------------------
def _require_scenario(scenario: str) -> str:
    if scenario not in SCENARIO_DEFINITIONS:
        raise HTTPException(status_code=422, detail=f"Unknown scenario '{scenario}'. Valid: {sorted(SCENARIO_DEFINITIONS)}")
    return scenario


def _require_district(district_id: str) -> None:
    if district_id not in DISTRICT_MAP:
        raise HTTPException(status_code=404, detail=f"Unknown district '{district_id}'")


def _require_sku(sku_id: str) -> None:
    if sku_id not in SKU_MAP:
        raise HTTPException(status_code=404, detail=f"Unknown SKU '{sku_id}'")


def _forecast(scenario: str) -> dict:
    return forecast_engine.forecast_all(
        horizon_weeks=6,
        scenario=scenario,
        live_restock_boosts=copilot_state.live_restock_boosts(),
    )


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class RestockTriggerRequest(BaseModel):
    district_id: str = Field(..., description="District ID e.g. PUNE")
    sku_id: str = Field(..., description="HPCL SKU ID")
    qty_cases: int = Field(default=12, ge=1, le=200)
    workshop_name: str = Field(default="Shree Ganesh Auto Care", max_length=120)
    mechanic_name: str = Field(default="Rajesh Kulkarni", max_length=80)
    channel: str = Field(default="WhatsApp 1-Tap Bot", max_length=40)


class PrepositionApproveRequest(BaseModel):
    district_id: str
    sku_id: str
    transfer_kl: float = Field(..., gt=0, le=500)
    plant_id: str


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "version": app.version,
        "model": forecast_engine.diagnostics.model_name,
        "holdout_wmape_pct": forecast_engine.diagnostics.holdout_wmape_pct,
        "database": str(store.path.name),
        "engine_source": ENGINE_SOURCE,
    }


@app.get("/api/catalog")
def get_catalog() -> dict:
    return {**catalog_summary(), "scenarios": list(SCENARIO_DEFINITIONS.values())}


@app.get("/api/forecast")
def get_forecast(
    scenario: str = Query(default="baseline"),
    district_id: Optional[str] = Query(default=None),
    sku_id: Optional[str] = Query(default=None),
) -> dict:
    _require_scenario(scenario)
    if district_id:
        _require_district(district_id)
    if sku_id:
        _require_sku(sku_id)

    result = dict(_forecast(scenario))
    for key in ("priority_prepositions", "all_records"):
        rows = result[key]
        if district_id:
            rows = [r for r in rows if r["district_id"] == district_id]
        if sku_id:
            rows = [r for r in rows if r["sku_id"] == sku_id]
        result[key] = rows
    result["approved_transfers"] = copilot_state.approved_transfers[:15]
    return result


@app.post("/api/preposition/approve")
def approve_preposition(req: PrepositionApproveRequest) -> dict:
    _require_district(req.district_id)
    _require_sku(req.sku_id)
    if req.plant_id not in PLANT_MAP:
        raise HTTPException(status_code=404, detail=f"Unknown plant '{req.plant_id}'")
    transfer = copilot_state.approve_preposition_transfer(
        district_id=req.district_id, sku_id=req.sku_id, transfer_kl=req.transfer_kl, plant_id=req.plant_id
    )
    store.save_transfer(transfer)
    store.log_event(
        "transfer",
        f"{transfer['transfer_kl']} KL of {transfer['sku_name']} scheduled {req.plant_id} → {transfer['district_name']}",
        transfer,
    )
    return {"ok": True, "transfer": transfer, "approved_transfers": copilot_state.approved_transfers[:15]}


@app.get("/api/micro-markets")
def get_micro_markets(archetype: str = Query(default="ALL"), region: str = Query(default="ALL")) -> dict:
    return compute_micro_market_opportunities(archetype_filter=archetype, region_filter=region)


@app.get("/api/copilot/state")
def get_copilot_state(asset_id: Optional[str] = Query(default=None), query: Optional[str] = Query(default=None)) -> dict:
    fitment = copilot_state.match_fitment(asset_id=asset_id, query=query)
    return {
        "fitment": fitment,
        "restock_orders": copilot_state.restock_orders,
        "fleet_health": copilot_state.compute_fleet_health(),
        "approved_transfers": copilot_state.approved_transfers,
    }


@app.post("/api/copilot/restock")
def trigger_restock(req: RestockTriggerRequest) -> dict:
    _require_district(req.district_id)
    _require_sku(req.sku_id)
    order = copilot_state.create_restock_order(
        district_id=req.district_id,
        sku_id=req.sku_id,
        qty_cases=req.qty_cases,
        workshop_name=req.workshop_name,
        mechanic_name=req.mechanic_name,
        channel=req.channel,
    )
    store.save_order(order)
    store.log_event(
        "restock",
        f"{order['workshop_name']} requested {order['qty_cases']} cases of {order['sku_name']} via {order['channel']}",
        order,
    )
    return {"ok": True, "order": order, "restock_orders": copilot_state.restock_orders}


@app.post("/api/copilot/restock/{order_id}/approve")
def approve_restock(order_id: str) -> dict:
    updated = copilot_state.approve_restock_order(order_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    store.save_order(updated)
    store.log_event("approve", f"{updated['distributor_name']} approved {order_id} for {updated['workshop_name']}", updated)
    return {"ok": True, "order": updated, "restock_orders": copilot_state.restock_orders}


@app.get("/api/impact")
def get_impact(
    scenario: str = Query(default="baseline"),
    loss_pct: float = Query(default=1.0, ge=0.1, le=10.0),
    realisation_inr_per_l: float = Query(default=250.0, ge=100.0, le=1000.0),
    capture_pct: float = Query(default=40.0, ge=0.0, le=100.0),
    rebalance_pct: float = Query(default=20.0, ge=0.0, le=100.0),
) -> dict:
    _require_scenario(scenario)
    return {
        "national": national_stake(loss_pct=loss_pct, realisation_inr_per_l=realisation_inr_per_l),
        "pilot": pilot_impact(_forecast(scenario), capture_pct=capture_pct, rebalance_pct=rebalance_pct),
    }


@app.get("/api/events")
def get_events(limit: int = Query(default=25, ge=1, le=200)) -> dict:
    return {"events": store.recent_events(limit)}


@app.post("/api/admin/reset")
def reset_demo() -> dict:
    """Clear persisted actions and return to the seeded demo state (used before a live demo)."""
    global copilot_state
    store.reset()
    copilot_state = WorkshopCopilotState()
    return {"ok": True}


# ---------------------------------------------------------------------------
# Decision intelligence: proof, explanation, simulation, optimisation
# ---------------------------------------------------------------------------
@app.get("/api/intel/backtest")
def get_backtest() -> dict:
    """Rolling-origin 4-week backtest: LubePulse ML vs the reactive reorder rule and naive baselines."""
    return {**intel.backtest(), "global_drivers": intel.global_importance()}


@app.get("/api/intel/explain")
def get_explanation(
    district_id: str = Query(...),
    sku_id: str = Query(...),
    scenario: str = Query(default="baseline"),
) -> dict:
    """Why the model expects this demand: driver effects, P10–P90 band and a plain-language reason."""
    _require_scenario(scenario)
    _require_district(district_id)
    _require_sku(sku_id)
    return intel.explain(district_id, sku_id, scenario, _forecast(scenario))


@app.get("/api/intel/twin")
def get_twin(
    scenario: str = Query(default="baseline"),
    service_level: float = Query(default=98.0, ge=80.0, le=99.9),
) -> dict:
    """6-week inventory digital twin (Monte Carlo): reactive ordering vs LubePulse on the same demand."""
    _require_scenario(scenario)
    boosts = copilot_state.live_restock_boosts()
    key = (scenario, round(service_level, 1), tuple(sorted((k, round(v, 2)) for k, v in boosts.items())))
    if key not in _twin_cache:
        if len(_twin_cache) > 32:
            _twin_cache.clear()
        _twin_cache[key] = intel.simulate(_forecast(scenario), scenario, service_level_pct=service_level)
    return _twin_cache[key]


@app.get("/api/intel/optimize")
def get_allocation(
    scenario: str = Query(default="baseline"),
    capacity_scale: float = Query(default=1.0, ge=0.3, le=3.0),
) -> dict:
    """Linear-programme routing of pre-positioning volume across the five plants under spare-capacity limits."""
    _require_scenario(scenario)
    return intel.optimize(_forecast(scenario), capacity_scale=capacity_scale)


@app.get("/api/intel/alert")
def get_whatsapp_alert(
    district_id: str = Query(...),
    sku_id: str = Query(...),
    scenario: str = Query(default="baseline"),
) -> dict:
    """The WhatsApp message a distributor would receive for one alert (template text for the pilot)."""
    _require_scenario(scenario)
    _require_district(district_id)
    _require_sku(sku_id)
    ex = intel.explain(district_id, sku_id, scenario, _forecast(scenario))
    dist = DISTRICT_MAP[district_id]
    msg = (
        f"*HP LubePulse alert* · {ex['district_name'].split(' (')[0]}\n"
        f"Grade: {ex['sku_name']}\n"
        f"Next-week demand: {ex['w1_forecast_kl']} KL (range {ex['band'][0]['p10']}–{ex['band'][0]['p90']} KL)\n"
        f"Your shelf cover: {ex['days_of_cover']} days\n"
        f"Action: {ex['action']}\n"
        f"Reply 1 to confirm the transfer, 2 to change quantity."
    )
    return {"to": dist.distributor_name, "channel": "WhatsApp Business API (template)", "message": msg, "explanation": ex}


# Serve built React app if present
_FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if _FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(_FRONTEND_DIST), html=True), name="static")
