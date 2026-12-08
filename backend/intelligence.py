"""Decision intelligence on top of the demand model: proof, explanation, simulation and optimisation.

* ``backtest``      – rolling-origin, 4-week-ahead recursive backtest of the ML model against the
                      distributor's reactive ordering rule and two naive baselines.
* ``explain``       – global driver importance (permutation) plus a per district-grade attribution and
                      P10/P90 forecast band, written as a plain-language reason.
* ``simulate``      – a 6-week inventory digital twin that replays the same demand under the reactive
                      policy and under LubePulse, and counts litres lost at the counter.
* ``optimize``      – a linear programme that routes pre-positioning volume from the five blending
                      plants under spare-capacity limits, against primary-plant-only routing.

All data in the prototype is simulated. Every assumption is a named constant so it can be audited.
"""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
from scipy.optimize import linprog
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance

from backend.catalog import BLENDING_PLANTS, DISTRICT_MAP, DISTRICTS, PLANT_MAP, SKU_MAP
from backend.forecasting import FEATURE_COLS, SCENARIO_DEFINITIONS, DemandForecastEngine, _build_supervised_features

# ---------------------------------------------------------------------------
# Assumptions (prototype values, replaced by HPCL data in the pilot)
# ---------------------------------------------------------------------------
BACKTEST_ORIGINS = (17, 19, 21, 23)          # forecast origins (week index) for the rolling backtest
BACKTEST_HORIZON = 4                          # weeks ahead
SHORT_SHELF_THRESHOLD = 0.90                  # planning to < 90% of real 4-week demand = shelf runs short
FREIGHT_INR_PER_KL_KM = 3.2                   # packed-lube road freight, ₹ per kilolitre-km (assumed)
ROAD_FACTOR = 1.25                            # road distance / great-circle distance
ROAD_KM_PER_DAY = 450.0
PLANT_SPARE_CAPACITY_KL = {                   # spare dispatch capacity for one pre-positioning cycle (assumed)
    "SILVASSA": 240.0,
    "MAZGAON": 150.0,
    "ENNORE": 190.0,
    "BAHADURGARH": 210.0,
    "KOLKATA": 140.0,
}
TWIN_SEED = 2026

DRIVER_GROUPS: Dict[str, List[str]] = {
    "Recent sales momentum": ["lag_1", "lag_2", "lag_4", "roll_mean_4", "roll_std_4"],
    "Vehicle registrations (VAHAN)": ["vahan_2w_growth_pct", "vahan_cv_growth_pct", "ev_penetration_pct"],
    "Freight & industrial activity": ["highway_freight_index", "industrial_cluster_index", "data_center_mw"],
    "Seasonality": ["seasonal_sin", "seasonal_cos"],
    "Cluster & grade profile": ["active_workshops", "tier_code", "sku_idx"],
}

DRIVER_PHRASES = {
    "Recent sales momentum": "sell-out has been rising over the last four weeks",
    "Vehicle registrations (VAHAN)": "new vehicle registrations in this cluster favour this grade",
    "Freight & industrial activity": "freight and industrial activity on this corridor is above normal",
    "Seasonality": "the seasonal cycle is turning upward",
    "Cluster & grade profile": "this cluster has a large workshop base for this grade",
    "Scenario uplift": "the selected market scenario adds demand",
}


def _hgb() -> HistGradientBoostingRegressor:
    return HistGradientBoostingRegressor(
        max_iter=160, learning_rate=0.06, max_depth=5, min_samples_leaf=12, random_state=42
    )


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _wmape(actual: np.ndarray, pred: np.ndarray) -> float:
    return float(np.sum(np.abs(actual - pred)) / max(np.sum(actual), 1e-9) * 100.0)


class DecisionIntelligence:
    def __init__(self, engine: DemandForecastEngine) -> None:
        self.engine = engine
        self.history = engine.history_df
        self.sup = _build_supervised_features(self.history)
        self.keys: List[Tuple[str, str]] = list(engine._grouped_history().keys())
        self._backtest: Optional[dict] = None
        self._global_importance: Optional[List[dict]] = None

    # ------------------------------------------------------------------
    # 1. Rolling-origin backtest
    # ------------------------------------------------------------------
    def backtest(self) -> dict:
        if self._backtest is not None:
            return self._backtest

        hist = self.history
        demand = hist.pivot_table(index=["district_id", "sku_id"], columns="week_idx", values="demand_kl")
        demand = demand.loc[self.keys]
        exog = hist.set_index(["district_id", "sku_id", "week_idx"])
        tiers = np.array([SKU_MAP[s].tier for _, s in self.keys])

        rows = []  # one row per (pair, origin, horizon)
        latest_origin_series = None
        for origin in BACKTEST_ORIGINS:
            model = _hgb()
            train = self.sup[self.sup["week_idx"] <= origin]
            model.fit(train[FEATURE_COLS], train["demand_kl"])

            buffers = demand.loc[:, :origin].to_numpy(dtype=float)
            reactive = 1.02 * demand.loc[:, origin - 11: origin - 8].to_numpy().mean(axis=1)
            naive = demand.loc[:, origin].to_numpy()
            ma4 = demand.loc[:, origin - 3: origin].to_numpy().mean(axis=1)

            ml_preds = np.zeros((len(self.keys), BACKTEST_HORIZON))
            for h in range(1, BACKTEST_HORIZON + 1):
                week = origin + h
                x = exog.loc[[(d, s, week) for d, s in self.keys], :].reset_index(drop=True)
                x["lag_1"] = buffers[:, -1]
                x["lag_2"] = buffers[:, -2]
                x["lag_4"] = buffers[:, -4]
                x["roll_mean_4"] = buffers[:, -4:].mean(axis=1)
                x["roll_std_4"] = buffers[:, -4:].std(axis=1, ddof=1)
                p = np.clip(model.predict(x[FEATURE_COLS]), 0.1, None)
                ml_preds[:, h - 1] = p
                buffers = np.hstack([buffers, p[:, None]])

            actual = demand.loc[:, origin + 1: origin + BACKTEST_HORIZON].to_numpy()
            for i in range(len(self.keys)):
                for h in range(BACKTEST_HORIZON):
                    rows.append({
                        "pair": i, "origin": origin, "h": h + 1, "tier": tiers[i],
                        "actual": actual[i, h], "ml": ml_preds[i, h],
                        "reactive": reactive[i], "naive": naive[i], "ma4": ma4[i],
                    })
            if origin == BACKTEST_ORIGINS[-1]:
                latest_origin_series = (origin, actual, ml_preds, reactive, naive, ma4)

        df = pd.DataFrame(rows)
        methods = {
            "ml": "LubePulse ML",
            "reactive": "Reactive reorder rule (today)",
            "ma4": "4-week moving average",
            "naive": "Last week repeated",
        }

        def method_stats(sub: pd.DataFrame) -> Dict[str, dict]:
            out = {}
            grouped = sub.groupby(["pair", "origin"])[["actual", *methods.keys()]].sum()
            for m in methods:
                short = (grouped[m] < SHORT_SHELF_THRESHOLD * grouped["actual"]).mean() * 100.0
                out[m] = {
                    "wmape_pct": round(_wmape(sub["actual"].to_numpy(), sub[m].to_numpy()), 1),
                    "bias_pct": round(float((sub[m].sum() - sub["actual"].sum()) / sub["actual"].sum() * 100.0), 1),
                    "short_shelf_rate_pct": round(float(short), 1),
                }
            return out

        overall = method_stats(df)
        by_horizon = []
        for h in range(1, BACKTEST_HORIZON + 1):
            sub = df[df["h"] == h]
            by_horizon.append({
                "horizon": f"W+{h}",
                **{m: round(_wmape(sub["actual"].to_numpy(), sub[m].to_numpy()), 1) for m in methods},
            })
        by_tier = []
        for tier in ["High-Margin Focus", "Core Volume", "Emerging EV/Thermal"]:
            sub = df[df["tier"] == tier]
            stats = method_stats(sub)
            by_tier.append({
                "tier": tier,
                "ml_wmape_pct": stats["ml"]["wmape_pct"],
                "reactive_wmape_pct": stats["reactive"]["wmape_pct"],
                "ml_short_pct": stats["ml"]["short_shelf_rate_pct"],
                "reactive_short_pct": stats["reactive"]["short_shelf_rate_pct"],
            })

        # Network-level chart for the most recent origin
        origin, actual, ml_preds, reactive, naive, ma4 = latest_origin_series
        net_demand = self.history.groupby("week_idx")["demand_kl"].sum()
        chart = []
        for w in range(origin - 7, origin + 1):
            chart.append({"week": f"W{w - origin:+d}" if w != origin else "Origin", "actual": round(float(net_demand[w]), 1)})
        for h in range(BACKTEST_HORIZON):
            chart.append({
                "week": f"W+{h + 1}",
                "actual": round(float(actual[:, h].sum()), 1),
                "ml": round(float(ml_preds[:, h].sum()), 1),
                "reactive": round(float(reactive.sum()), 1),
                "naive": round(float(naive.sum()), 1),
            })
        chart[7]["ml"] = chart[7]["actual"]
        chart[7]["reactive"] = chart[7]["actual"]
        chart[7]["naive"] = chart[7]["actual"]

        ml, rx = overall["ml"], overall["reactive"]
        pair_sums = df.groupby(["pair", "origin"])[["actual", "ml"]].sum()
        pair_rel_err = (pair_sums["ml"] - pair_sums["actual"]) / pair_sums["actual"]
        self._backtest = {
            "pair_4w_rel_error_std_pct": round(float(pair_rel_err.std()) * 100.0, 1),
            "design": {
                "origins": [int(o) for o in BACKTEST_ORIGINS],
                "horizon_weeks": BACKTEST_HORIZON,
                "pairs": len(self.keys),
                "forecasts_scored": int(len(df)),
                "method": "Model retrained at each origin on data up to that week only, then forecast 4 weeks recursively (no future sales leak).",
                "short_shelf_definition": f"Plan below {int(SHORT_SHELF_THRESHOLD * 100)}% of the real 4-week demand for a district-grade pair.",
            },
            "methods": methods,
            "overall": overall,
            "by_horizon": by_horizon,
            "by_tier": by_tier,
            "chart": chart,
            "headline": {
                "ml_wmape_pct": ml["wmape_pct"],
                "reactive_wmape_pct": rx["wmape_pct"],
                "error_reduction_pct": round((1 - ml["wmape_pct"] / rx["wmape_pct"]) * 100.0, 0),
                "ml_short_shelf_pct": ml["short_shelf_rate_pct"],
                "reactive_short_shelf_pct": rx["short_shelf_rate_pct"],
            },
        }
        return self._backtest

    # ------------------------------------------------------------------
    # 2. Explainability
    # ------------------------------------------------------------------
    def global_importance(self) -> List[dict]:
        if self._global_importance is not None:
            return self._global_importance
        max_w = int(self.sup["week_idx"].max())
        train = self.sup[self.sup["week_idx"] <= max_w - 4]
        val = self.sup[self.sup["week_idx"] > max_w - 4]
        model = _hgb().fit(train[FEATURE_COLS], train["demand_kl"])
        result = permutation_importance(
            model, val[FEATURE_COLS], val["demand_kl"], n_repeats=6, random_state=7,
            scoring="neg_mean_absolute_error",
        )
        imp = dict(zip(FEATURE_COLS, np.maximum(result.importances_mean, 0.0)))
        total = sum(imp.values()) or 1.0
        groups = []
        for g, cols in DRIVER_GROUPS.items():
            groups.append({
                "driver": g,
                "share_pct": round(sum(imp[c] for c in cols) / total * 100.0, 1),
                "features": [{"feature": c, "share_pct": round(imp[c] / total * 100.0, 1)} for c in cols],
            })
        groups.sort(key=lambda r: -r["share_pct"])
        self._global_importance = groups
        return groups

    def explain(self, district_id: str, sku_id: str, scenario: str, forecast: dict) -> dict:
        eng = self.engine
        grouped = eng._grouped_history()
        latest_w = int(self.history["week_idx"].max())
        sc = SCENARIO_DEFINITIONS[scenario]

        def feature_row(key: Tuple[str, str]) -> Dict[str, float]:
            g = grouped[key]
            last = g.iloc[-1]
            vals = g["demand_kl"].to_numpy(dtype=float)
            w = latest_w + 1
            return {
                "lag_1": vals[-1], "lag_2": vals[-2], "lag_4": vals[-4],
                "roll_mean_4": vals[-4:].mean(), "roll_std_4": vals[-4:].std(ddof=1),
                "highway_freight_index": float(last["highway_freight_index"]) * sc["freight_mult"],
                "ev_penetration_pct": float(last["ev_penetration_pct"]) * sc["ev_mult"],
                "vahan_2w_growth_pct": float(last["vahan_2w_growth_pct"]) * sc["two_w_mult"],
                "vahan_cv_growth_pct": float(last["vahan_cv_growth_pct"]),
                "industrial_cluster_index": float(last["industrial_cluster_index"]) * sc["industrial_mult"],
                "data_center_mw": float(last["data_center_mw"]),
                "active_workshops": float(last["active_workshops"]),
                "seasonal_sin": math.sin(2 * math.pi * w / 26.0),
                "seasonal_cos": math.cos(2 * math.pi * w / 26.0),
                "tier_code": float(last["tier_code"]),
                "sku_idx": float(last["sku_idx"]),
            }

        target = feature_row((district_id, sku_id))
        peers = pd.DataFrame([feature_row((d.district_id, sku_id)) for d in DISTRICTS])
        reference = peers.median().to_dict()

        def predict(row: Dict[str, float]) -> float:
            return float(eng.model.predict(pd.DataFrame([row])[FEATURE_COLS])[0])

        raw = predict(target)
        baseline = predict(reference)
        contributions = []
        for g, cols in DRIVER_GROUPS.items():
            swapped = dict(target)
            for c in cols:
                swapped[c] = reference[c]
            contributions.append({"driver": g, "effect_kl": round(raw - predict(swapped), 2)})
        mult = eng._exogenous_uplift_factor(sku_id, sc)
        scenario_effect = raw * (0.4 + 0.6 * mult) - raw
        if abs(scenario_effect) > 0.005:
            contributions.append({"driver": "Scenario uplift", "effect_kl": round(scenario_effect, 2)})
        contributions.sort(key=lambda r: -abs(r["effect_kl"]))

        rec = next(r for r in forecast["all_records"] if r["district_id"] == district_id and r["sku_id"] == sku_id)
        rel = eng.diagnostics.residual_rel_std
        band = []
        for h, f in enumerate(rec["forecast_weekly_kl"], start=1):
            spread = 1.2816 * rel * math.sqrt(h)
            band.append({"week": f"W+{h}", "p50": f, "p10": round(f * max(0.05, 1 - spread), 2), "p90": round(f * (1 + spread), 2)})

        ups = [c for c in contributions if c["effect_kl"] > 0][:2]
        reason_bits = [DRIVER_PHRASES[c["driver"]] for c in ups]
        peer_gap_pct = (raw - baseline) / max(baseline, 0.1) * 100.0
        sku = SKU_MAP[sku_id]
        dist = DISTRICT_MAP[district_id]
        narrative = (
            f"{sku.name} in {dist.name.split(' (')[0]} is forecast at {rec['forecast_weekly_kl'][0]} KL next week, "
            f"{abs(peer_gap_pct):.0f}% {'above' if peer_gap_pct >= 0 else 'below'} a typical cluster for this grade"
            + (f", mainly because {' and '.join(reason_bits)}." if reason_bits else ".")
            + f" The distributor's reorder rule still plans {rec['reactive_baseline_weekly_kl']} KL a week from older sales,"
            f" and shelf cover is only {rec['days_of_cover']} days against a {rec['lead_days']}-day plant lead time."
        )
        action = (
            f"Dispatch {rec['preposition_kl']} KL from {rec['plant_id']} now." if rec["preposition_kl"] > 0
            else "No transfer needed; keep monitoring."
        )
        reactive_plan = rec["reactive_baseline_weekly_kl"]
        return {
            "district_id": district_id,
            "sku_id": sku_id,
            "district_name": rec["district_name"],
            "reactive_plan_kl": reactive_plan,
            "gap_vs_reactive_pct": round((rec["forecast_weekly_kl"][0] / max(reactive_plan, 0.1) - 1) * 100.0, 0),
            "days_of_cover": rec["days_of_cover"],
            "lead_days": rec["lead_days"],
            "preposition_kl": rec["preposition_kl"],
            "sku_name": rec["sku_name"],
            "status": rec["status"],
            "w1_forecast_kl": rec["forecast_weekly_kl"][0],
            "peer_median_kl": round(baseline, 2),
            "contributions": contributions,
            "band": band,
            "narrative": narrative,
            "action": action,
            "global_drivers": self.global_importance(),
            "method_note": "Effect = change in next-week forecast when this driver group is set to the median cluster for the same grade (occlusion attribution; effects are approximate and need not sum exactly).",
        }

    # ------------------------------------------------------------------
    # 3. Inventory digital twin (Monte Carlo)
    # ------------------------------------------------------------------
    def _horizon_sigma(self, horizon: int) -> np.ndarray:
        """Relative demand error per week ahead, taken from the ML backtest (WMAPE × 1.25 ≈ σ)."""
        bh = [row["ml"] for row in self.backtest()["by_horizon"]]
        step = bh[-1] - bh[-2]
        vals = [bh[h] if h < len(bh) else bh[-1] + step * (h - len(bh) + 1) for h in range(horizon)]
        return np.array(vals) / 100.0 * 1.25

    @staticmethod
    def _run_twin(records: List[dict], realised: np.ndarray, sigma: np.ndarray, detail: bool,
                  safety_sigma: float, service_z: float) -> dict:
        horizon = realised.shape[1]
        out = {p: {"demand": 0.0, "served": 0.0, "lost": 0.0, "lost_margin": 0.0, "lost_revenue": 0.0,
                   "stockout_pair_weeks": 0, "inventory_sum": 0.0, "shipped": 0.0} for p in ("reactive", "lubepulse")}
        weekly = np.zeros((horizon, 5))  # demand, lost_rx, lost_lp, stock_rx, stock_lp
        cells: Dict[Tuple[str, int, str], List[float]] = {}
        pair_lost = []
        for idx, r in enumerate(records):
            f = np.array(r["forecast_weekly_kl"], dtype=float)
            d = realised[idx]
            unit_margin = 1000.0 * r["asp_inr_per_liter"] * r["margin_pct"] / 100.0
            unit_revenue = 1000.0 * r["asp_inr_per_liter"]
            lead_weeks = 1 if r["lead_days"] <= 7 else 2
            safety = service_z * safety_sigma
            weekly[:, 0] += d
            lost_by_policy = {}
            for policy in ("reactive", "lubepulse"):
                stock = r["on_hand_kl"]
                pipeline = np.zeros(horizon + lead_weeks + 2)
                pipeline[0] += r["in_transit_kl"]
                if policy == "lubepulse":
                    pipeline[0] += r["preposition_kl"]
                lost_total = 0.0
                t = out[policy]
                for h in range(horizon):
                    arrivals = pipeline[h] + (r["reactive_baseline_weekly_kl"] if policy == "reactive" else 0.0)
                    available = stock + arrivals
                    served = min(available, d[h])
                    lost = d[h] - served
                    stock = available - served
                    lost_total += lost
                    t["demand"] += d[h]
                    t["served"] += served
                    t["lost"] += lost
                    t["lost_margin"] += lost * unit_margin
                    t["lost_revenue"] += lost * unit_revenue
                    t["inventory_sum"] += stock
                    t["shipped"] += arrivals
                    if lost > 1e-6:
                        t["stockout_pair_weeks"] += 1
                    col = 1 if policy == "reactive" else 2
                    weekly[h, col] += lost
                    weekly[h, col + 2] += stock
                    if detail:
                        cell = cells.setdefault((r["district_id"], h + 1, policy), [0.0, 0.0, 0])
                        cell[0] += stock
                        cell[1] += lost
                        cell[2] += 1 if lost > 1e-6 else 0
                    # Replenishment decision at the end of week h
                    if policy == "reactive":
                        if lost > 1e-6 and h + 1 + lead_weeks < len(pipeline):
                            # Distributor reorders only after the shelf empties, sized on stale sales.
                            pipeline[h + 1 + lead_weeks] += 1.5 * r["trailing_4w_avg_kl"]
                    else:
                        # Weekly review: LubePulse re-forecasts with the sell-out it has just observed
                        # (ratio of actual to forecast so far), then orders up to next week's forecast + safety stock.
                        ratio = float(np.sum(d[: h + 1]) / max(np.sum(f[: h + 1]), 1e-9))
                        nxt = (f[h + 1] if h + 1 < horizon else f[h]) * ratio
                        target = nxt * (1 + safety)
                        pipeline[h + 1] += max(0.0, target - stock - pipeline[h + 1])
                lost_by_policy[policy] = lost_total
            pair_lost.append(lost_by_policy)
        return {"totals": out, "weekly": weekly, "cells": cells, "pair_lost": pair_lost}

    def simulate(self, forecast: dict, scenario: str, runs: int = 40, service_level_pct: float = 98.0) -> dict:
        records = forecast["all_records"]
        horizon = len(records[0]["forecast_weekly_kl"])
        sigma = self._horizon_sigma(horizon)
        rng = np.random.default_rng(TWIN_SEED + list(SCENARIO_DEFINITIONS).index(scenario))
        fc = np.array([r["forecast_weekly_kl"] for r in records], dtype=float)
        dist_index = {d.district_id: i for i, d in enumerate(DISTRICTS)}
        d_idx = np.array([dist_index[r["district_id"]] for r in records])

        # Persistent per-pair model miss, calibrated on the backtest's 4-week pair-level error spread.
        bias_sd = self.backtest()["pair_4w_rel_error_std_pct"] / 100.0
        # Safety stock is sized on the model's own one-week error plus its pair-level miss.
        from scipy.stats import norm
        service_z = float(norm.ppf(min(max(service_level_pct, 50.0), 99.9) / 100.0))
        safety_sigma = float(math.sqrt(sigma[0] ** 2 + bias_sd ** 2))

        run_results = []
        for run in range(runs):
            z_pair = rng.normal(size=fc.shape)
            z_dist = rng.normal(size=(len(DISTRICTS), horizon))[d_idx]
            bias = rng.normal(0.0, bias_sd, size=(fc.shape[0], 1))
            shock = sigma[None, :] * (0.6 * z_pair + 0.8 * z_dist)
            realised = fc * np.clip((1.0 + bias) * (1.0 + shock), 0.5, 1.8)
            run_results.append(self._run_twin(records, realised, sigma, detail=True,
                                              safety_sigma=safety_sigma, service_z=service_z))

        def summarise(policy: str) -> dict:
            arr = {k: np.array([rr["totals"][policy][k] for rr in run_results]) for k in run_results[0]["totals"][policy]}
            fill = arr["served"] / arr["demand"] * 100.0
            return {
                "demand_kl": round(float(arr["demand"].mean()), 1),
                "served_kl": round(float(arr["served"].mean()), 1),
                "lost_kl": round(float(arr["lost"].mean()), 1),
                "lost_kl_p10": round(float(np.percentile(arr["lost"], 10)), 1),
                "lost_kl_p90": round(float(np.percentile(arr["lost"], 90)), 1),
                "fill_rate_pct": round(float(fill.mean()), 2),
                "fill_rate_p10": round(float(np.percentile(fill, 10)), 2),
                "stockout_pair_weeks": int(round(arr["stockout_pair_weeks"].mean())),
                "lost_margin_lakhs": round(float(arr["lost_margin"].mean()) / 1e5, 1),
                "lost_revenue_lakhs": round(float(arr["lost_revenue"].mean()) / 1e5, 1),
                "avg_inventory_kl": round(float(arr["inventory_sum"].mean()) / horizon, 1),
                "shipped_kl": round(float(arr["shipped"].mean()), 1),
            }

        rx, lp = summarise("reactive"), summarise("lubepulse")
        weekly_mean = np.mean([rr["weekly"] for rr in run_results], axis=0)
        weeks = [{
            "week": f"W+{h + 1}",
            "demand": round(float(weekly_mean[h, 0]), 1),
            "lost_reactive": round(float(weekly_mean[h, 1]), 1),
            "lost_lubepulse": round(float(weekly_mean[h, 2]), 1),
            "stock_reactive": round(float(weekly_mean[h, 3]), 1),
            "stock_lubepulse": round(float(weekly_mean[h, 4]), 1),
        } for h in range(horizon)]

        # Per-district timeline averaged over all runs (drives the 3D time scrubber)
        cells: Dict[Tuple[str, int, str], List[float]] = {}
        for rr in run_results:
            for key, (s_kl, l_kl, n_out) in rr["cells"].items():
                acc = cells.setdefault(key, [0.0, 0.0, 0.0])
                acc[0] += s_kl / runs
                acc[1] += l_kl / runs
                acc[2] += n_out / runs
        start_stock: Dict[str, float] = {}
        for r in records:
            start_stock[r["district_id"]] = start_stock.get(r["district_id"], 0.0) + r["on_hand_kl"]
        week_demand = {d.district_id: [0.0] * (horizon + 1) for d in DISTRICTS}
        for r in records:
            week_demand[r["district_id"]][0] += r["trailing_4w_avg_kl"]
            for h in range(horizon):
                week_demand[r["district_id"]][h + 1] += r["forecast_weekly_kl"][h]
        timeline = []
        for dd in DISTRICTS:
            for h in range(horizon + 1):
                row = {"district_id": dd.district_id, "week": h, "demand_kl": round(week_demand[dd.district_id][h], 1)}
                for policy in ("reactive", "lubepulse"):
                    if h == 0:
                        row[policy] = {"stock": round(start_stock[dd.district_id], 1), "lost": 0.0, "stockout_skus": 0}
                    else:
                        s, l, n = cells.get((dd.district_id, h, policy), [0.0, 0.0, 0])
                        row[policy] = {"stock": round(s, 1), "lost": round(l, 2), "stockout_skus": round(n, 1)}
                timeline.append(row)

        district_rollup = []
        for dd in DISTRICTS:
            rows = [c for c in timeline if c["district_id"] == dd.district_id]
            district_rollup.append({
                "district_id": dd.district_id,
                "name": dd.name.split(" (")[0],
                "lost_reactive_kl": round(sum(c["reactive"]["lost"] for c in rows), 1),
                "lost_lubepulse_kl": round(sum(c["lubepulse"]["lost"] for c in rows), 1),
            })
        district_rollup.sort(key=lambda r: -r["lost_reactive_kl"])

        return {
            "scenario": scenario,
            "horizon_weeks": horizon,
            "runs": runs,
            "service_level_pct": service_level_pct,
            "policies": {
                "reactive": {"label": "Reactive (reorder after the shelf empties)", **rx},
                "lubepulse": {"label": "LubePulse (forecast-driven pre-positioning)", **lp},
            },
            "delta": {
                "fill_rate_pts": round(lp["fill_rate_pct"] - rx["fill_rate_pct"], 2),
                "lost_kl_avoided": round(rx["lost_kl"] - lp["lost_kl"], 1),
                "lost_sales_reduction_pct": round((1 - lp["lost_kl"] / max(rx["lost_kl"], 1e-9)) * 100.0, 0),
                "margin_saved_lakhs": round(rx["lost_margin_lakhs"] - lp["lost_margin_lakhs"], 1),
                "revenue_saved_lakhs": round(rx["lost_revenue_lakhs"] - lp["lost_revenue_lakhs"], 1),
                "stockout_weeks_avoided": rx["stockout_pair_weeks"] - lp["stockout_pair_weeks"],
                "inventory_change_pct": round((lp["avg_inventory_kl"] / max(rx["avg_inventory_kl"], 1e-9) - 1) * 100.0, 1),
            },
            "weekly": weeks,
            "timeline": timeline,
            "districts": district_rollup,
            "sigma_by_week_pct": [round(float(s) * 100, 1) for s in sigma],
            "assumptions": [
                f"{runs} Monte Carlo runs. Realised demand = ML forecast × error that grows with weeks ahead "
                f"(σ {sigma[0] * 100:.0f}% → {sigma[-1] * 100:.0f}%, from the backtest), shared district shocks, and a persistent "
                f"per-pair model miss (σ {bias_sd * 100:.0f}%, from the backtest's 4-week pair errors).",
                "Reactive: standing order sized on sales from 8–11 weeks ago; an extra order is raised only after a stockout and lands after the plant lead time.",
                "LubePulse: pre-positioning lands in week 1, then weekly re-forecasting from observed sell-out and an order-up-to policy (next week's forecast + safety stock at the chosen service level).",
                "Unmet demand is lost to a rival brand at the counter (not back-ordered).",
            ],
        }

    # ------------------------------------------------------------------
    # 4. Plant allocation optimiser
    # ------------------------------------------------------------------
    def optimize(self, forecast: dict, capacity_scale: float = 1.0) -> dict:
        needs: Dict[str, float] = {}
        margin_per_kl: Dict[str, float] = {}
        for r in forecast["all_records"]:
            if r["status"] in ("CRITICAL_STOCKOUT", "PREPOSITION_NOW") and r["preposition_kl"] > 0:
                needs[r["district_id"]] = needs.get(r["district_id"], 0.0) + r["preposition_kl"]
                margin_per_kl[r["district_id"]] = margin_per_kl.get(r["district_id"], 0.0) + \
                    r["preposition_kl"] * 1000.0 * r["asp_inr_per_liter"] * r["margin_pct"] / 100.0
        districts = [d for d in DISTRICTS if needs.get(d.district_id, 0) > 0]
        plants = BLENDING_PLANTS
        cap = np.array([PLANT_SPARE_CAPACITY_KL[p.id] * capacity_scale for p in plants])
        need = np.array([needs[d.district_id] for d in districts])
        penalty = np.array([margin_per_kl[d.district_id] / needs[d.district_id] for d in districts])

        km = np.array([[_haversine_km(p.lat, p.lon, d.lat, d.lon) * ROAD_FACTOR for d in districts] for p in plants])
        freight = km * FREIGHT_INR_PER_KL_KM
        lead = 1 + np.ceil(km / ROAD_KM_PER_DAY)

        n_p, n_d = len(plants), len(districts)
        # Variables: x[p, d] (n_p*n_d) then unmet[d] (n_d). Small lead-time tie-breaker (₹150 per KL-day).
        c = np.concatenate([(freight + 150.0 * lead).ravel(), penalty])
        a_eq = np.zeros((n_d, n_p * n_d + n_d))
        for j in range(n_d):
            for i in range(n_p):
                a_eq[j, i * n_d + j] = 1.0
            a_eq[j, n_p * n_d + j] = 1.0
        a_ub = np.zeros((n_p, n_p * n_d + n_d))
        for i in range(n_p):
            a_ub[i, i * n_d: (i + 1) * n_d] = 1.0
        res = linprog(c, A_ub=a_ub, b_ub=cap, A_eq=a_eq, b_eq=need, bounds=(0, None), method="highs")
        x = res.x[: n_p * n_d].reshape(n_p, n_d)
        unmet = res.x[n_p * n_d:]

        # Benchmark: each district served only by its primary plant, first come first served by margin.
        base_x = np.zeros_like(x)
        remaining = cap.copy()
        order = np.argsort(-penalty)
        plant_idx = {p.id: i for i, p in enumerate(plants)}
        for j in order:
            i = plant_idx[districts[j].primary_plant_id]
            q = min(need[j], remaining[i])
            base_x[i, j] = q
            remaining[i] -= q
        base_unmet = need - base_x.sum(axis=0)

        def cost(xm: np.ndarray) -> float:
            return float((xm * freight).sum())

        def weighted_lead(xm: np.ndarray) -> float:
            return float((xm * lead).sum() / max(xm.sum(), 1e-9))

        flows = []
        for i, p in enumerate(plants):
            for j, d in enumerate(districts):
                if x[i, j] > 0.05:
                    flows.append({
                        "plant_id": p.id, "district_id": d.district_id, "district_name": d.name.split(" (")[0],
                        "kl": round(float(x[i, j]), 1), "km": round(float(km[i, j])),
                        "lead_days": int(lead[i, j]), "freight_inr": round(float(x[i, j] * freight[i, j])),
                        "is_primary": p.id == d.primary_plant_id,
                    })
        flows.sort(key=lambda f: -f["kl"])
        plant_use = [{
            "plant_id": p.id, "name": p.name, "capacity_kl": round(float(cap[i]), 1),
            "used_kl": round(float(x[i].sum()), 1),
            "utilisation_pct": round(float(x[i].sum() / max(cap[i], 1e-9) * 100.0), 0),
        } for i, p in enumerate(plants)]

        opt_unmet_margin = float((unmet * penalty).sum())
        base_unmet_margin = float((base_unmet * penalty).sum())
        return {
            "status": "optimal" if res.status == 0 else res.message,
            "capacity_scale": capacity_scale,
            "total_need_kl": round(float(need.sum()), 1),
            "optimised": {
                "served_kl": round(float(x.sum()), 1),
                "unmet_kl": round(float(unmet.sum()), 1),
                "freight_lakhs": round(cost(x) / 1e5, 2),
                "avg_lead_days": round(weighted_lead(x), 1),
                "margin_left_at_risk_lakhs": round(opt_unmet_margin / 1e5, 1),
                "cross_region_kl": round(sum(f["kl"] for f in flows if not f["is_primary"]), 1),
            },
            "primary_only": {
                "served_kl": round(float(base_x.sum()), 1),
                "unmet_kl": round(float(base_unmet.sum()), 1),
                "freight_lakhs": round(cost(base_x) / 1e5, 2),
                "avg_lead_days": round(weighted_lead(base_x), 1),
                "margin_left_at_risk_lakhs": round(base_unmet_margin / 1e5, 1),
            },
            "flows": flows,
            "plants": plant_use,
            "assumptions": [
                f"Spare plant capacity for this cycle (KL): {', '.join(f'{k} {v:.0f}' for k, v in PLANT_SPARE_CAPACITY_KL.items())} × {capacity_scale}.",
                f"Freight ₹{FREIGHT_INR_PER_KL_KM}/KL-km on road distance (great-circle × {ROAD_FACTOR}); lead time = 1 day + 1 day per {ROAD_KM_PER_DAY:.0f} km.",
                "Unserved volume is costed at the grade's lost margin; solved as a linear programme (HiGHS).",
            ],
        }
