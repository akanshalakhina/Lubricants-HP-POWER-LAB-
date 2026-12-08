"""ML demand forecasting (HistGradientBoostingRegressor) and inventory pre-positioning engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Literal, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor

from backend.catalog import DISTRICTS, DISTRICT_MAP, PLANT_MAP, SKU_MAP
from backend.data_engine import compute_current_distributor_inventory, generate_panel_history

ScenarioName = Literal[
    "baseline",
    "monsoon_freight_surge",
    "ev_fleet_acceleration",
    "festive_2w_spike",
]

SCENARIO_DEFINITIONS: Dict[str, dict] = {
    "baseline": {
        "id": "baseline",
        "label": "Current Market Trajectory",
        "summary": "Live VAHAN registration trends, seasonal highway freight, and steady BS-VI/EV transition.",
        "freight_mult": 1.0,
        "ev_mult": 1.0,
        "two_w_mult": 1.0,
        "industrial_mult": 1.0,
    },
    "monsoon_freight_surge": {
        "id": "monsoon_freight_surge",
        "label": "Post-Monsoon Freight & Mining Surge",
        "summary": "+24% NH corridor freight & quarry/infra activity lifting HP Milcy Gen6 and HP Enklo 68.",
        "freight_mult": 1.24,
        "ev_mult": 1.0,
        "two_w_mult": 1.05,
        "industrial_mult": 1.18,
    },
    "ev_fleet_acceleration": {
        "id": "ev_fleet_acceleration",
        "label": "EV Fleet & Data Center Immersion Wave",
        "summary": "+38% e-2W/3W fleet rollouts and hyperscale cooling demand across Tier-1 hubs.",
        "freight_mult": 1.02,
        "ev_mult": 1.38,
        "two_w_mult": 1.08,
        "industrial_mult": 1.12,
    },
    "festive_2w_spike": {
        "id": "festive_2w_spike",
        "label": "Festive 2W & Tractor Service Peak",
        "summary": "+22% workshop oil-change velocity across 2-wheelers (HP Racer) and rural agri belts.",
        "freight_mult": 1.08,
        "ev_mult": 1.05,
        "two_w_mult": 1.26,
        "industrial_mult": 1.04,
    },
}

FEATURE_COLS = [
    "lag_1",
    "lag_2",
    "lag_4",
    "roll_mean_4",
    "roll_std_4",
    "highway_freight_index",
    "ev_penetration_pct",
    "vahan_2w_growth_pct",
    "vahan_cv_growth_pct",
    "industrial_cluster_index",
    "data_center_mw",
    "active_workshops",
    "seasonal_sin",
    "seasonal_cos",
    "tier_code",
    "sku_idx",
]


def _build_supervised_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.sort_values(["district_id", "sku_id", "week_idx"]).copy()
    grp = df.groupby(["district_id", "sku_id"])["demand_kl"]
    df["lag_1"] = grp.shift(1)
    df["lag_2"] = grp.shift(2)
    df["lag_4"] = grp.shift(4)
    shifted_grp = df.groupby(["district_id", "sku_id"])["lag_1"]
    df["roll_mean_4"] = shifted_grp.transform(lambda s: s.rolling(4).mean())
    df["roll_std_4"] = shifted_grp.transform(lambda s: s.rolling(4).std()).fillna(0.1)
    return df.dropna(subset=["lag_4", "roll_mean_4"]).reset_index(drop=True)


@dataclass
class ModelDiagnostics:
    model_name: str
    training_rows: int
    holdout_weeks: int
    holdout_wmape_pct: float
    holdout_mae_kl: float
    residual_rel_std: float


class DemandForecastEngine:
    """Trains a panel ML model on 28 weeks of HPCL district-SKU demand and serves 6-week forecasts."""

    def __init__(self) -> None:
        self.history_df = generate_panel_history(n_weeks=28)
        self.inventory = compute_current_distributor_inventory(self.history_df)
        self.model = HistGradientBoostingRegressor(
            max_iter=160,
            learning_rate=0.06,
            max_depth=5,
            min_samples_leaf=12,
            random_state=42,
        )
        self.diagnostics = self._train_and_validate()

    def _train_and_validate(self) -> ModelDiagnostics:
        sup_df = _build_supervised_features(self.history_df)
        max_w = int(sup_df["week_idx"].max())
        train_df = sup_df[sup_df["week_idx"] <= max_w - 4]
        val_df = sup_df[sup_df["week_idx"] > max_w - 4]

        val_model = HistGradientBoostingRegressor(
            max_iter=160,
            learning_rate=0.06,
            max_depth=5,
            min_samples_leaf=12,
            random_state=42,
        )
        val_model.fit(train_df[FEATURE_COLS], train_df["demand_kl"])
        preds = np.clip(val_model.predict(val_df[FEATURE_COLS]), 0.1, None)
        actuals = val_df["demand_kl"].to_numpy()
        mae = float(np.mean(np.abs(actuals - preds)))
        wmape = float(np.sum(np.abs(actuals - preds)) / np.sum(actuals) * 100.0)
        rel_std = float(np.std((actuals - preds) / np.maximum(actuals, 0.2)))

        # Refit final model on all supervised weeks
        self.model.fit(sup_df[FEATURE_COLS], sup_df["demand_kl"])

        return ModelDiagnostics(
            model_name="HistGradientBoostingRegressor (Panel Lag + VAHAN/Freight Exogenous)",
            training_rows=int(len(sup_df)),
            holdout_weeks=4,
            holdout_wmape_pct=round(wmape, 2),
            holdout_mae_kl=round(mae, 3),
            residual_rel_std=round(max(0.06, rel_std), 3),
        )

    def _exogenous_uplift_factor(self, sku_id: str, scenario_cfg: dict) -> float:
        """Applies transparent scenario multipliers to the exogenous drivers feeding recursive forecasts."""
        if sku_id in ("HP-MILCY-TURBO-GEN6", "HP-MILCY-CNG-15W40"):
            return scenario_cfg["freight_mult"]
        if sku_id in ("HP-EV-TRANS-FLUID", "HP-EV-KOOLGARD-OAT", "HP-HYTHERM-DIELECTRIC"):
            return scenario_cfg["ev_mult"]
        if sku_id in ("HP-RACER-SYNTH-10W30", "HP-RACER-SKUTEX-10W30", "HP-LAAL-GHODA-20W40"):
            return scenario_cfg["two_w_mult"]
        return scenario_cfg["industrial_mult"]

    def _grouped_history(self) -> Dict[Tuple[str, str], pd.DataFrame]:
        if getattr(self, "_grouped_cache", None) is None:
            self._grouped_cache = {
                k: g.sort_values("week_idx")
                for k, g in self.history_df.groupby(["district_id", "sku_id"])
            }
        return self._grouped_cache

    def _ml_forecasts(self, scenario: str, horizon_weeks: int) -> Dict[Tuple[str, str], List[float]]:
        """Recursive multi-step ML forecast for every district-SKU pair, batched per horizon step and cached per scenario."""
        cache = getattr(self, "_ml_cache", None)
        if cache is None:
            cache = self._ml_cache = {}
        key = (scenario, horizon_weeks)
        if key in cache:
            return cache[key]

        sc_cfg = SCENARIO_DEFINITIONS[scenario]
        latest_w = int(self.history_df["week_idx"].max())
        grouped = self._grouped_history()
        keys = list(grouped.keys())
        last_rows = pd.DataFrame([grouped[k].iloc[-1] for k in keys]).reset_index(drop=True)
        buffers = np.array([grouped[k]["demand_kl"].to_numpy(dtype=float) for k in keys])
        sc_mults = np.array([self._exogenous_uplift_factor(k[1], sc_cfg) for k in keys])

        static = pd.DataFrame({
            "highway_freight_index": last_rows["highway_freight_index"].astype(float) * sc_cfg["freight_mult"],
            "ev_penetration_pct": last_rows["ev_penetration_pct"].astype(float) * sc_cfg["ev_mult"],
            "vahan_2w_growth_pct": last_rows["vahan_2w_growth_pct"].astype(float) * sc_cfg["two_w_mult"],
            "vahan_cv_growth_pct": last_rows["vahan_cv_growth_pct"].astype(float),
            "industrial_cluster_index": last_rows["industrial_cluster_index"].astype(float) * sc_cfg["industrial_mult"],
            "data_center_mw": last_rows["data_center_mw"].astype(float),
            "active_workshops": last_rows["active_workshops"].astype(int),
            "tier_code": last_rows["tier_code"].astype(int),
            "sku_idx": last_rows["sku_idx"].astype(int),
        })

        preds = np.zeros((len(keys), horizon_weeks))
        for h in range(1, horizon_weeks + 1):
            future_w = latest_w + h
            tail4 = buffers[:, -4:]
            x = static.copy()
            x["lag_1"] = buffers[:, -1]
            x["lag_2"] = buffers[:, -2]
            x["lag_4"] = buffers[:, -4]
            x["roll_mean_4"] = tail4.mean(axis=1)
            x["roll_std_4"] = tail4.std(axis=1, ddof=1)
            x["seasonal_sin"] = float(np.sin(2 * np.pi * future_w / 26.0))
            x["seasonal_cos"] = float(np.cos(2 * np.pi * future_w / 26.0))
            raw = self.model.predict(x[FEATURE_COLS])
            # Blend ML prediction with structural exogenous scenario slope for crisp scenario elasticity
            adj = np.maximum(0.15, raw * (0.4 + 0.6 * sc_mults))
            preds[:, h - 1] = adj
            buffers = np.hstack([buffers, adj[:, None]])

        result = {k: [round(float(v), 2) for v in preds[i]] for i, k in enumerate(keys)}
        cache[key] = result
        return result

    def forecast_all(
        self,
        horizon_weeks: int = 6,
        scenario: str = "baseline",
        live_restock_boosts: Optional[Dict[Tuple[str, str], float]] = None,
    ) -> dict:
        if scenario not in SCENARIO_DEFINITIONS:
            scenario = "baseline"
        sc_cfg = SCENARIO_DEFINITIONS[scenario]
        live_boosts = live_restock_boosts or {}

        records: List[dict] = []
        grouped = self._grouped_history()
        ml_forecasts = self._ml_forecasts(scenario, horizon_weeks)

        for (dist_id, sku_id), grp in grouped.items():
            dist = DISTRICT_MAP[dist_id]
            sku = SKU_MAP[sku_id]
            plant = PLANT_MAP[dist.primary_plant_id]
            inv = self.inventory[(dist_id, sku_id)]

            hist_vals = grp["demand_kl"].to_list()
            weekly_forecast: List[float] = list(ml_forecasts[(dist_id, sku_id)])

            # Incorporate any live mechanic 1-tap restock trigger from Copilot tab
            boost_kl = float(live_boosts.get((dist_id, sku_id), 0.0))
            if boost_kl > 0:
                weekly_forecast[0] = round(weekly_forecast[0] + boost_kl, 2)

            total_4w_kl = round(sum(weekly_forecast[:4]), 2)
            total_6w_kl = round(sum(weekly_forecast), 2)
            avg_weekly_fc = total_6w_kl / horizon_weeks
            daily_rate_kl = max(0.02, avg_weekly_fc / 7.0)

            on_hand = inv["on_hand_kl"]
            in_transit = inv["in_transit_kl"]
            effective_cover_kl = on_hand + in_transit
            days_of_cover = round(on_hand / daily_rate_kl, 1)

            # P90 safety stock for 2 weeks + plant lead time
            lead_days = (
                plant.dispatch_lead_days_same_region
                if plant.region == dist.region
                else plant.dispatch_lead_days_cross_region
            )
            cover_target_weeks = 2.2 + (lead_days / 7.0)
            safety_buffer_kl = 1.28 * self.diagnostics.residual_rel_std * avg_weekly_fc * np.sqrt(cover_target_weeks)
            target_stock_kl = avg_weekly_fc * cover_target_weeks + safety_buffer_kl

            preposition_kl = round(max(0.0, target_stock_kl - effective_cover_kl), 2)
            reactive_4w_supply_kl = inv["reactive_baseline_weekly_kl"] * 4.0 + on_hand
            reactive_shortfall_kl = round(max(0.0, total_4w_kl - reactive_4w_supply_kl), 2)

            # Risk classification
            stockout_prob = float(
                np.clip((1.0 - (effective_cover_kl / max(total_4w_kl * 0.65, 0.2))) * 100.0, 4.0, 96.0)
            )
            if days_of_cover < 10.5:
                status = "CRITICAL_STOCKOUT"
            elif days_of_cover < 16.5 and preposition_kl > 0.25:
                status = "PREPOSITION_NOW"
            elif days_of_cover > 52.0:
                status = "OVERSTOCK_CAPITAL"
            else:
                status = "HEALTHY"

            overstock_kl = round(max(0.0, on_hand - avg_weekly_fc * 5.0), 2) if days_of_cover > 52.0 else 0.0
            overstock_capital_inr = round(overstock_kl * 1000.0 * sku.asp_inr_per_liter * (1 - sku.margin_pct / 100.0), 0)
            at_risk_margin_inr = round(
                reactive_shortfall_kl * 1000.0 * sku.asp_inr_per_liter * (sku.margin_pct / 100.0), 0
            )

            records.append({
                "district_id": dist_id,
                "district_name": dist.name,
                "state": dist.state,
                "region": dist.region,
                "distributor_name": dist.distributor_name,
                "plant_id": plant.id,
                "plant_name": plant.name,
                "lead_days": lead_days,
                "sku_id": sku_id,
                "sku_name": sku.name,
                "brand_family": sku.brand_family,
                "tier": sku.tier,
                "margin_pct": sku.margin_pct,
                "asp_inr_per_liter": sku.asp_inr_per_liter,
                "on_hand_kl": on_hand,
                "in_transit_kl": in_transit,
                "trailing_4w_avg_kl": inv["trailing_4w_avg_kl"],
                "reactive_baseline_weekly_kl": inv["reactive_baseline_weekly_kl"],
                "forecast_weekly_kl": weekly_forecast,
                "forecast_4w_kl": total_4w_kl,
                "forecast_6w_kl": total_6w_kl,
                "days_of_cover": days_of_cover,
                "stockout_prob_pct": round(stockout_prob, 1),
                "preposition_kl": preposition_kl,
                "reactive_shortfall_kl": reactive_shortfall_kl,
                "at_risk_margin_inr": int(at_risk_margin_inr),
                "overstock_kl": overstock_kl,
                "overstock_capital_inr": int(overstock_capital_inr),
                "status": status,
                "live_copilot_boost_kl": round(boost_kl, 2),
                "history_tail_kl": [round(float(x), 2) for x in hist_vals[-8:]],
            })

        # Aggregate KPIs & prioritized action queues
        critical_items = [r for r in records if r["status"] in ("CRITICAL_STOCKOUT", "PREPOSITION_NOW")]
        critical_items.sort(key=lambda r: (0 if r["status"] == "CRITICAL_STOCKOUT" else 1, -r["at_risk_margin_inr"]))

        overstock_items = [r for r in records if r["status"] == "OVERSTOCK_CAPITAL"]
        overstock_items.sort(key=lambda r: -r["overstock_capital_inr"])

        total_6w_demand_kl = round(sum(r["forecast_6w_kl"] for r in records), 1)
        total_at_risk_margin_lakhs = round(sum(r["at_risk_margin_inr"] for r in records) / 100000.0, 2)
        total_trapped_capital_lakhs = round(sum(r["overstock_capital_inr"] for r in records) / 100000.0, 2)
        total_preposition_kl = round(sum(r["preposition_kl"] for r in critical_items), 1)

        # District-level rollups for the India Map
        district_summaries = []
        for d in DISTRICTS:
            d_recs = [r for r in records if r["district_id"] == d.district_id]
            d_crit = sum(1 for r in d_recs if r["status"] == "CRITICAL_STOCKOUT")
            d_prep = sum(1 for r in d_recs if r["status"] == "PREPOSITION_NOW")
            d_over = sum(1 for r in d_recs if r["status"] == "OVERSTOCK_CAPITAL")
            d_margin_risk_l = round(sum(r["at_risk_margin_inr"] for r in d_recs) / 100000.0, 2)
            d_fc_6w = round(sum(r["forecast_6w_kl"] for r in d_recs), 1)
            district_summaries.append({
                "district_id": d.district_id,
                "name": d.name,
                "state": d.state,
                "region": d.region,
                "lat": d.lat,
                "lon": d.lon,
                "primary_plant_id": d.primary_plant_id,
                "distributor_name": d.distributor_name,
                "active_workshops": d.active_workshops,
                "ev_penetration_pct": d.ev_penetration_pct,
                "data_center_mw_pipeline": d.data_center_mw_pipeline,
                "critical_skus": d_crit,
                "preposition_skus": d_prep,
                "overstock_skus": d_over,
                "forecast_6w_kl": d_fc_6w,
                "at_risk_margin_lakhs": d_margin_risk_l,
                "profile_tags": d.profile_tags,
            })

        return {
            "scenario": sc_cfg,
            "diagnostics": {
                "model_name": self.diagnostics.model_name,
                "training_rows": self.diagnostics.training_rows,
                "holdout_weeks": self.diagnostics.holdout_weeks,
                "holdout_wmape_pct": self.diagnostics.holdout_wmape_pct,
                "holdout_mae_kl": self.diagnostics.holdout_mae_kl,
            },
            "kpis": {
                "total_6w_forecast_kl": total_6w_demand_kl,
                "at_risk_skus_count": len(critical_items),
                "critical_skus_count": sum(1 for r in records if r["status"] == "CRITICAL_STOCKOUT"),
                "protected_margin_lakhs": total_at_risk_margin_lakhs,
                "trapped_capital_lakhs": total_trapped_capital_lakhs,
                "recommended_preposition_kl": total_preposition_kl,
            },
            "district_summaries": district_summaries,
            "priority_prepositions": critical_items[:28],
            "overstock_rebalances": overstock_items[:12],
            "all_records": records,
        }
