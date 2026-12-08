"""Deterministic, realistic telemetry generator for 16 Indian districts x 10 HPCL lubricant SKUs over 28 weeks."""

from __future__ import annotations

import math
from datetime import date, timedelta
from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

from backend.catalog import DISTRICTS, DISTRICT_MAP, PLANT_MAP, SKUS, SKU_MAP, DistrictCluster, LubeSKU


def _affinity_multiplier(d: DistrictCluster, s: LubeSKU) -> float:
    """Computes realistic demand intensity based on district vehicle/industrial composition."""
    base = (d.active_workshops / 320.0)
    if s.sku_id == "HP-RACER-SYNTH-10W30":
        return base * (1.1 + d.vahan_2w_growth_pct / 45.0) * (1.15 if "2W" in " ".join(d.profile_tags) else 0.92)
    if s.sku_id == "HP-RACER-SKUTEX-10W30":
        return base * (1.0 + d.vahan_2w_growth_pct / 50.0) * (1.2 if d.ev_penetration_pct > 12 else 0.95)
    if s.sku_id == "HP-MILCY-TURBO-GEN6":
        return base * d.highway_freight_index * (1.0 + d.vahan_cv_growth_pct / 40.0)
    if s.sku_id == "HP-MILCY-CNG-15W40":
        cng_boost = 1.45 if any(k in " ".join(d.profile_tags) for k in ["CNG", "NCR", "E-Commerce"]) else 0.75
        return base * cng_boost * (0.9 + d.vahan_cv_growth_pct / 60.0)
    if s.sku_id == "HP-LAAL-GHODA-20W40":
        agri_boost = 1.65 if any(k in " ".join(d.profile_tags) for k in ["Tractor", "Agri", "Mining", "Quarry"]) else 0.65
        return base * agri_boost
    if s.sku_id == "HP-NEOSYNTH-0W20":
        urban_boost = 1.45 if d.data_center_mw_pipeline > 40 or "PV" in " ".join(d.profile_tags) else 0.78
        return base * urban_boost * (1.0 + d.vahan_2w_growth_pct / 80.0)
    if s.sku_id == "HP-ENKLO-68":
        return base * (d.industrial_cluster_index ** 1.35) * 1.15
    if s.sku_id == "HP-EV-TRANS-FLUID":
        return max(0.18, base * (d.ev_penetration_pct / 12.5) * 0.52)
    if s.sku_id == "HP-EV-KOOLGARD-OAT":
        return max(0.16, base * (d.ev_penetration_pct / 14.0) * 0.48)
    if s.sku_id == "HP-HYTHERM-DIELECTRIC":
        return max(0.08, (d.data_center_mw_pipeline / 95.0) * 0.65 + (d.industrial_cluster_index - 0.8) * 0.18)
    return base


def _weekly_trend_rate(d: DistrictCluster, s: LubeSKU) -> float:
    """Weekly structural trend slope reflecting BS-VI, EV, and DC transitions."""
    if s.tier == "Emerging EV/Thermal":
        return 0.014 + (d.ev_penetration_pct / 1200.0)
    if s.sku_id == "HP-LAAL-GHODA-20W40":
        # Urbanizing hubs gradually shift away from legacy 20W-40 -> creates overstock traps
        return -0.009 if d.ev_penetration_pct > 13.0 else 0.002
    if s.tier == "High-Margin Focus":
        return 0.006 + (d.vahan_2w_growth_pct / 3200.0)
    return 0.002


def generate_panel_history(n_weeks: int = 28, anchor_date: date = date(2026, 11, 30)) -> pd.DataFrame:
    """Builds a 28-week historical panel dataframe (16 districts x 10 SKUs = 160 series)."""
    rng = np.random.default_rng(4206)
    rows: List[dict] = []

    # Base weekly volume scale in Kiloliters (KL) per district-SKU pair
    sku_base_kl = {
        "HP-RACER-SYNTH-10W30": 6.4,
        "HP-RACER-SKUTEX-10W30": 4.8,
        "HP-MILCY-TURBO-GEN6": 14.5,
        "HP-MILCY-CNG-15W40": 5.6,
        "HP-LAAL-GHODA-20W40": 9.8,
        "HP-NEOSYNTH-0W20": 4.1,
        "HP-ENKLO-68": 11.2,
        "HP-EV-TRANS-FLUID": 1.45,
        "HP-EV-KOOLGARD-OAT": 1.65,
        "HP-HYTHERM-DIELECTRIC": 1.9,
    }

    start_monday = anchor_date - timedelta(days=7 * (n_weeks - 1))

    for d_idx, d in enumerate(DISTRICTS):
        for s_idx, s in enumerate(SKUS):
            base_kl = sku_base_kl[s.sku_id] * _affinity_multiplier(d, s)
            trend = _weekly_trend_rate(d, s)
            phase = (d_idx * 0.43 + s_idx * 0.71) % (2 * math.pi)

            for w in range(n_weeks):
                wk_date = start_monday + timedelta(days=7 * w)
                # Seasonal signal: late-Q3 / festive + post-monsoon freight surge in recent weeks
                seasonal = 1.0 + 0.11 * math.sin((2 * math.pi * w / 26.0) + phase)
                freight_pulse = 1.0
                if s.sku_id in ("HP-MILCY-TURBO-GEN6", "HP-ENKLO-68") and w >= n_weeks - 6:
                    freight_pulse += 0.08 * (w - (n_weeks - 7)) / 6.0 * d.highway_freight_index
                if s.sku_id in ("HP-RACER-SYNTH-10W30", "HP-RACER-SKUTEX-10W30") and w >= n_weeks - 5:
                    freight_pulse += 0.06 * (d.vahan_2w_growth_pct / 15.0)
                if s.tier == "Emerging EV/Thermal" and w >= n_weeks - 6:
                    freight_pulse += 0.09 * (w - (n_weeks - 7)) / 6.0

                # Exogenous features at week w (slowly evolving)
                wk_freight = d.highway_freight_index * (1.0 + 0.05 * math.sin(w / 4.2 + d_idx))
                wk_ev = d.ev_penetration_pct * (1.0 + 0.008 * max(0, w - 12))
                wk_2w = d.vahan_2w_growth_pct * (1.0 + 0.04 * math.cos(w / 5.0))
                wk_ind = d.industrial_cluster_index * (1.0 + 0.03 * math.sin(w / 6.0))

                noise = rng.normal(1.0, 0.045)
                demand_kl = max(0.15, base_kl * ((1.0 + trend) ** w) * seasonal * freight_pulse * noise)

                rows.append({
                    "district_id": d.district_id,
                    "sku_id": s.sku_id,
                    "week_idx": w,
                    "week_start": wk_date.isoformat(),
                    "demand_kl": round(float(demand_kl), 3),
                    "highway_freight_index": round(float(wk_freight), 3),
                    "ev_penetration_pct": round(float(wk_ev), 3),
                    "vahan_2w_growth_pct": round(float(wk_2w), 3),
                    "vahan_cv_growth_pct": round(float(d.vahan_cv_growth_pct), 3),
                    "industrial_cluster_index": round(float(wk_ind), 3),
                    "data_center_mw": float(d.data_center_mw_pipeline),
                    "active_workshops": int(d.active_workshops),
                    "seasonal_sin": round(math.sin(2 * math.pi * w / 26.0), 4),
                    "seasonal_cos": round(math.cos(2 * math.pi * w / 26.0), 4),
                    "tier_code": 2 if s.tier == "Emerging EV/Thermal" else (1 if s.tier == "High-Margin Focus" else 0),
                    "sku_idx": s_idx,
                })

    return pd.DataFrame(rows)


def compute_current_distributor_inventory(history_df: pd.DataFrame) -> Dict[Tuple[str, str], dict]:
    """
    Simulates realistic current distributor stock positions reflecting HPCL's root-cause problem:
    - Reactive trailing ordering leaves high-growth / BS-VI / EV SKUs tight or near-stockout.
    - Legacy mono/older diesel SKUs (e.g. HP Laal Ghoda in urban hubs) accumulate excess capital.
    """
    rng = np.random.default_rng(9102)
    latest_week = int(history_df["week_idx"].max())
    recent = history_df[history_df["week_idx"] >= latest_week - 3]
    older = history_df[(history_df["week_idx"] >= latest_week - 11) & (history_df["week_idx"] <= latest_week - 8)]

    inv: Dict[Tuple[str, str], dict] = {}
    for (dist_id, sku_id), grp in recent.groupby(["district_id", "sku_id"]):
        sku = SKU_MAP[sku_id]
        dist = DISTRICT_MAP[dist_id]
        trailing_4w_avg = float(grp["demand_kl"].mean())
        old_avg = float(
            older[(older["district_id"] == dist_id) & (older["sku_id"] == sku_id)]["demand_kl"].mean()
        )
        # Reactive ordering lags by 4-8 weeks in fast-accelerating hotspots, while legacy grades sit overstocked:
        is_ev_dc_hotspot = dist.ev_penetration_pct > 14.0 or dist.data_center_mw_pipeline > 80.0
        is_freight_hotspot = dist.highway_freight_index > 1.28
        is_2w_hotspot = dist.vahan_2w_growth_pct > 13.5

        if sku.tier == "Emerging EV/Thermal" and is_ev_dc_hotspot:
            cover_weeks = float(rng.uniform(0.70, 1.45))
        elif sku.sku_id == "HP-MILCY-TURBO-GEN6" and is_freight_hotspot:
            cover_weeks = float(rng.uniform(0.85, 1.50))
        elif sku.sku_id == "HP-RACER-SYNTH-10W30" and is_2w_hotspot:
            cover_weeks = float(rng.uniform(0.85, 1.55))
        elif sku.sku_id == "HP-NEOSYNTH-0W20" and dist.data_center_mw_pipeline > 100.0:
            cover_weeks = float(rng.uniform(1.05, 1.85))
        elif sku.tier == "High-Margin Focus" and (is_freight_hotspot or is_2w_hotspot):
            cover_weeks = float(rng.uniform(1.65, 2.35))
        elif sku.sku_id == "HP-LAAL-GHODA-20W40" and dist.ev_penetration_pct > 13.0:
            # Trapped working capital in urbanizing hubs
            cover_weeks = float(rng.uniform(7.6, 10.4))
        else:
            cover_weeks = float(rng.uniform(2.6, 4.1))

        on_hand_kl = round(max(0.25, trailing_4w_avg * cover_weeks), 2)
        in_transit_kl = round(max(0.0, old_avg * (0.45 if cover_weeks < 2.0 else 0.75)), 2)
        reactive_order_kl = round(max(0.2, old_avg * 1.02), 2)
        inv[(dist_id, sku_id)] = {
            "on_hand_kl": on_hand_kl,
            "in_transit_kl": in_transit_kl,
            "trailing_4w_avg_kl": round(trailing_4w_avg, 2),
            "reactive_baseline_weekly_kl": reactive_order_kl,
        }
    return inv
