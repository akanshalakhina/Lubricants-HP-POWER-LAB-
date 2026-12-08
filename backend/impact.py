"""Business-case maths behind the pitch: national revenue at stake and modelled pilot impact.

Every number here is either a public input (HPCL FY26 lubricant volume) or an explicit, adjustable assumption,
so the deck and the app always show the same, traceable figures.
"""

from __future__ import annotations

HPCL_LUBE_VOLUME_TMT_FY26 = 686.0  # HPCL Integrated Annual Report 2025-26 (verify against filing)
LUBE_DENSITY_KG_PER_L = 0.88
DEFAULT_REALISATION_INR_PER_L = 250.0


def national_stake(
    loss_pct: float = 1.0,
    volume_tmt: float = HPCL_LUBE_VOLUME_TMT_FY26,
    realisation_inr_per_l: float = DEFAULT_REALISATION_INR_PER_L,
) -> dict:
    """Revenue exposed if `loss_pct` of HPCL's annual lubricant volume is lost at the workshop counter."""
    lost_tonnes = volume_tmt * 1000.0 * (loss_pct / 100.0)
    lost_litres = lost_tonnes * 1000.0 / LUBE_DENSITY_KG_PER_L
    revenue_cr = lost_litres * realisation_inr_per_l / 1e7
    return {
        "volume_tmt": volume_tmt,
        "loss_pct": loss_pct,
        "realisation_inr_per_l": realisation_inr_per_l,
        "lost_million_litres": round(lost_litres / 1e6, 2),
        "revenue_at_stake_cr": round(revenue_cr, 1),
        "assumptions": [
            f"Density {LUBE_DENSITY_KG_PER_L} kg/L",
            f"Average realisation ₹{realisation_inr_per_l:.0f}/L (illustrative)",
            f"HPCL lubricant volume {volume_tmt:.0f} TMT (FY26 annual report)",
        ],
    }


def pilot_impact(forecast: dict, capture_pct: float = 40.0, rebalance_pct: float = 20.0) -> dict:
    """Pilot outcome modelled on the live forecast: share of exposed margin protected and trapped cash released."""
    kpis = forecast["kpis"]
    records = forecast["all_records"]
    critical = [r for r in records if r["status"] == "CRITICAL_STOCKOUT"]
    prep = [r for r in records if r["status"] == "PREPOSITION_NOW"]

    margin_exposed_l = float(kpis["protected_margin_lakhs"])
    trapped_l = float(kpis["trapped_capital_lakhs"])
    margin_protected_l = margin_exposed_l * capture_pct / 100.0
    cash_freed_l = trapped_l * rebalance_pct / 100.0
    stockouts_avoided = round(len(critical) * capture_pct / 100.0)

    return {
        "inputs": {"capture_pct": capture_pct, "rebalance_pct": rebalance_pct},
        "network": {
            "district_sku_pairs": len(records),
            "critical_pairs": len(critical),
            "preposition_pairs": len(prep),
            "margin_exposed_lakhs": round(margin_exposed_l, 1),
            "trapped_capital_lakhs": round(trapped_l, 1),
        },
        "outcome": {
            "margin_protected_lakhs": round(margin_protected_l, 1),
            "cash_freed_lakhs": round(cash_freed_l, 1),
            "stockouts_avoided": stockouts_avoided,
            "stockout_reduction_pct": round(capture_pct, 0),
        },
        "note": "Modelled on simulated district-SKU data; the pilot replaces this with HPCL secondary-sales data.",
    }
