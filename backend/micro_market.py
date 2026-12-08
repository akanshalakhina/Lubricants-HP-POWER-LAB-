"""Hidden Micro-Market Discovery Engine: surfaces unserved high-potential pincodes using vehicle, EV, highway & industrial signals."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import List

from backend.catalog import DISTRICT_MAP, PLANT_MAP, SKU_MAP


@dataclass(frozen=True)
class MicroMarketPincode:
    pincode: str
    locality: str
    district_id: str
    district_name: str
    state: str
    archetype: str  # "EV Fleet Hub" | "Data Center & Tech Park" | "Highway Transport Nagar" | "Industrial CNC Belt" | "Peri-Urban 2W Corridor"
    registered_vehicles_2w_3w: int
    commercial_fleet_daily_transits: int
    independent_workshops: int
    current_hpcl_coverage_pct: float
    competitor_share_pct: float
    ev_fleet_units: int
    data_center_mw: float
    nearest_distributor_km: float
    recommended_skus: List[str]
    starter_bundle_kl: float
    projected_monthly_margin_inr: int
    why_hidden_signal: str


MICRO_MARKET_SEED: List[MicroMarketPincode] = [
    MicroMarketPincode(
        "560048", "Mahadevapura - Whitefield DC & e-Fleet", "BENGALURU", "Bengaluru (Peenya-Whitefield)", "Karnataka",
        "Data Center & Tech Park", 64500, 3200, 88, 18.0, 62.0, 9400, 145.0, 14.5,
        ["HP-HYTHERM-DIELECTRIC", "HP-EV-TRANS-FLUID", "HP-NEOSYNTH-0W20"], 6.4, 712000,
        "4 hyperscale DC builds + 3,800 last-mile EV vans charging at night hubs; legacy bazaar distributors carry zero EV/thermal SKUs.",
    ),
    MicroMarketPincode(
        "410501", "Chakan Phase II - Talegaon Auto Belt", "PUNE", "Pune (Chakan-Pimpri)", "Maharashtra",
        "Industrial CNC Belt", 51200, 7400, 114, 29.0, 54.0, 4100, 38.0, 19.2,
        ["HP-ENKLO-68", "HP-MILCY-TURBO-GEN6", "HP-RACER-SYNTH-10W30"], 11.2, 684000,
        "Tier-2 auto ancillary CNC clusters added 26% hydraulic capacity; existing distributor serves only main highway frontage.",
    ),
    MicroMarketPincode(
        "602105", "Sriperumbudur - Oragadam SIPCOT", "CHENNAI", "Chennai (Sriperumbudur-Oragadam)", "Tamil Nadu",
        "Data Center & Tech Park", 48900, 6800, 96, 24.0, 58.0, 5200, 110.0, 16.0,
        ["HP-ENKLO-68", "HP-HYTHERM-DIELECTRIC", "HP-EV-KOOLGARD-OAT"], 9.8, 635000,
        "Subsea landing + cloud campuses + e-bus depots scaling fast while local stockists only carry legacy mineral oils.",
    ),
    MicroMarketPincode(
        "122413", "Manesar - IMT Transport & E-Commerce", "BHIWADI", "Bhiwadi-Gurugram (NCR)", "Haryana",
        "Highway Transport Nagar", 42800, 11800, 142, 31.0, 51.0, 6800, 52.0, 12.4,
        ["HP-MILCY-TURBO-GEN6", "HP-MILCY-CNG-15W40", "HP-EV-TRANS-FLUID"], 14.5, 695000,
        "Night-shift fulfillment line-haul trucks + CNG last-mile hubs suffer repeat 15W-40 CK-4 stockouts on NH-48.",
    ),
    MicroMarketPincode(
        "635126", "Hosur SIPCOT - EV 2W Assembly Cluster", "HOSUR", "Hosur (Krishnagiri Belt)", "Tamil Nadu",
        "EV Fleet Hub", 78400, 2900, 108, 22.0, 55.0, 12600, 12.0, 15.8,
        ["HP-EV-TRANS-FLUID", "HP-RACER-SYNTH-10W30", "HP-EV-KOOLGARD-OAT"], 7.6, 548000,
        "Highest per-capita EV 2W & sporty motorcycle growth in South India; workshops want synthetic + e-drive bundles.",
    ),
    MicroMarketPincode(
        "394221", "Hazira Port & GIDC Heavy Corridor", "SURAT", "Surat (Hazira-Sachin)", "Gujarat",
        "Industrial CNC Belt", 36500, 9600, 94, 34.0, 49.0, 2200, 14.0, 17.5,
        ["HP-MILCY-TURBO-GEN6", "HP-ENKLO-68", "HP-MILCY-CNG-15W40"], 13.0, 592000,
        "Port drayage BS-VI tippers + textile sizing hydraulics bypass nearby bazaar stockists via informal bulk brokers.",
    ),
    MicroMarketPincode(
        "502319", "Patancheru - Pashamylaram Pharma & DC", "HYDERABAD", "Hyderabad (Patancheru-ORR)", "Telangana",
        "Data Center & Tech Park", 53400, 4600, 82, 26.0, 56.0, 5900, 120.0, 18.0,
        ["HP-HYTHERM-DIELECTRIC", "HP-ENKLO-68", "HP-RACER-SKUTEX-10W30"], 8.4, 578000,
        "ORR West data center builds + pharma utility chillers create high-margin synthetic heat-transfer & hydraulic demand.",
    ),
    MicroMarketPincode(
        "226008", "Sarojini Nagar - Transport Nagar NH-27", "LUCKNOW", "Lucknow (NH-27 / Amausi)", "Uttar Pradesh",
        "Peri-Urban 2W Corridor", 92000, 5400, 165, 21.0, 61.0, 11200, 18.0, 11.5,
        ["HP-RACER-SYNTH-10W30", "HP-RACER-SKUTEX-10W30", "HP-MILCY-CNG-15W40"], 10.6, 562000,
        "Explosive e-3W + commuter 2W density along Outer Ring Road with 165 unmapped independent mechanics.",
    ),
    MicroMarketPincode(
        "441108", "MIHAN Cargo & Butibori MIDC", "NAGPUR", "Nagpur (MIHAN)", "Maharashtra",
        "Highway Transport Nagar", 29400, 12400, 118, 27.0, 52.0, 1900, 16.0, 21.4,
        ["HP-MILCY-TURBO-GEN6", "HP-ENKLO-68", "HP-LAAL-GHODA-20W40"], 15.2, 610000,
        "East-West & North-South NH-44 crossroads: long-haul drivers switch brands whenever 15L CK-4 buckets are out of stock.",
    ),
    MicroMarketPincode(
        "382110", "Sanand GIDC - Auto & EV Park", "AHMEDABAD", "Ahmedabad (Sanand)", "Gujarat",
        "EV Fleet Hub", 47600, 5100, 76, 28.0, 50.0, 6400, 35.0, 16.2,
        ["HP-NEOSYNTH-0W20", "HP-EV-KOOLGARD-OAT", "HP-EV-TRANS-FLUID"], 7.9, 515000,
        "OEM supplier ecosystem shifting rapidly toward passenger hybrids & EV powertrain testing workshops.",
    ),
    MicroMarketPincode(
        "454775", "Pithampur Sector III Auto-Pharma", "INDORE", "Indore (Pithampur SEZ)", "Madhya Pradesh",
        "Industrial CNC Belt", 38900, 6200, 89, 25.0, 57.0, 2800, 20.0, 22.0,
        ["HP-ENKLO-68", "HP-MILCY-TURBO-GEN6", "HP-RACER-SYNTH-10W30"], 9.5, 488000,
        "High workshop density inside SEZ periphery currently served only via weekly Ad-hoc sub-dealers.",
    ),
    MicroMarketPincode(
        "831013", "Adityapur Industrial Area Phase V", "JAMSHEDPUR", "Jamshedpur-Raipur Mining Arc", "Jharkhand",
        "Industrial CNC Belt", 28500, 8800, 98, 30.0, 53.0, 1200, 6.0, 15.0,
        ["HP-ENKLO-68", "HP-MILCY-TURBO-GEN6", "HP-LAAL-GHODA-20W40"], 12.8, 534000,
        "Heavy hydraulic press & mining tipper fleet requires 210L drum uptime guarantee within 24 hours.",
    ),
]


def compute_micro_market_opportunities(
    archetype_filter: str = "ALL",
    region_filter: str = "ALL",
) -> dict:
    """Scores and ranks hidden micro-market pincodes based on unserved whitespace and margin density."""
    items: List[dict] = []
    for m in MICRO_MARKET_SEED:
        dist = DISTRICT_MAP[m.district_id]
        if region_filter != "ALL" and dist.region != region_filter:
            continue
        if archetype_filter != "ALL" and m.archetype != archetype_filter:
            continue

        plant = PLANT_MAP[dist.primary_plant_id]
        # Composite White-Space Opportunity Score (0 - 100)
        whitespace_gap = (100.0 - m.current_hpcl_coverage_pct) / 100.0
        workshop_signal = min(1.0, m.independent_workshops / 140.0)
        ev_dc_signal = min(1.0, (m.ev_fleet_units / 10000.0) * 0.55 + (m.data_center_mw / 120.0) * 0.45)
        freight_signal = min(1.0, m.commercial_fleet_daily_transits / 11000.0)
        distance_penalty = min(0.15, m.nearest_distributor_km / 180.0)

        raw_score = (
            whitespace_gap * 38.0
            + workshop_signal * 24.0
            + max(ev_dc_signal, freight_signal) * 30.0
            + (1.0 - distance_penalty) * 8.0
        )
        opportunity_score = round(min(97.5, max(52.0, raw_score)), 1)

        sku_details = [
            {
                "sku_id": sid,
                "name": SKU_MAP[sid].name,
                "tier": SKU_MAP[sid].tier,
                "margin_pct": SKU_MAP[sid].margin_pct,
                "pack": SKU_MAP[sid].pack_size_label,
            }
            for sid in m.recommended_skus
        ]

        d = asdict(m)
        d.update({
            "region": dist.region,
            "distributor_name": dist.distributor_name,
            "primary_plant_name": plant.name,
            "opportunity_score": opportunity_score,
            "sku_details": sku_details,
        })
        items.append(d)

    items.sort(key=lambda x: -x["opportunity_score"])
    total_monthly_uplift_lakhs = round(sum(x["projected_monthly_margin_inr"] for x in items) / 100000.0, 2)
    total_workshops = sum(x["independent_workshops"] for x in items)
    avg_coverage = round(sum(x["current_hpcl_coverage_pct"] for x in items) / max(1, len(items)), 1)

    return {
        "summary": {
            "untapped_pincodes_count": len(items),
            "unmapped_workshops_count": total_workshops,
            "avg_hpcl_coverage_pct": avg_coverage,
            "projected_monthly_margin_lakhs": total_monthly_uplift_lakhs,
        },
        "archetypes": sorted(list({m.archetype for m in MICRO_MARKET_SEED})),
        "pincodes": items,
    }
