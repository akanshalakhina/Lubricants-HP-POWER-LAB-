"""Domain catalog of HPCL Lubricants SKUs, blending hubs, Indian district clusters, and OEM fitment specs."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Dict, List


@dataclass(frozen=True)
class BlendingPlant:
    id: str
    name: str
    region: str
    lat: float
    lon: float
    dispatch_lead_days_same_region: int
    dispatch_lead_days_cross_region: int


@dataclass(frozen=True)
class LubeSKU:
    sku_id: str
    name: str
    brand_family: str
    segment: str
    pack_size_label: str
    liters_per_unit: float
    margin_pct: float
    asp_inr_per_liter: float
    tier: str  # "High-Margin Focus" | "Core Volume" | "Emerging EV/Thermal"
    viscosity_or_spec: str
    description: str


@dataclass(frozen=True)
class DistrictCluster:
    district_id: str
    name: str
    state: str
    region: str
    primary_plant_id: str
    lat: float
    lon: float
    distributor_name: str
    active_workshops: int
    vahan_2w_growth_pct: float
    vahan_cv_growth_pct: float
    ev_penetration_pct: float
    highway_freight_index: float  # 0.7 - 1.5
    industrial_cluster_index: float  # 0.7 - 1.5
    data_center_mw_pipeline: float
    profile_tags: List[str]


BLENDING_PLANTS: List[BlendingPlant] = [
    BlendingPlant("SILVASSA", "Silvassa Lube Blending Plant", "West", 20.27, 73.01, 2, 5),
    BlendingPlant("MAZGAON", "Mazgaon Lube Terminal, Mumbai", "West", 18.97, 72.84, 2, 5),
    BlendingPlant("ENNORE", "Chennai / Ennore Lube Hub", "South", 13.22, 80.32, 2, 5),
    BlendingPlant("BAHADURGARH", "Bahadurgarh North Lube Depot", "North", 28.69, 76.92, 2, 5),
    BlendingPlant("KOLKATA", "Budge Budge Lube Hub, Kolkata", "East", 22.48, 88.18, 2, 5),
]

PLANT_MAP: Dict[str, BlendingPlant] = {p.id: p for p in BLENDING_PLANTS}


SKUS: List[LubeSKU] = [
    LubeSKU(
        sku_id="HP-RACER-SYNTH-10W30",
        name="HP Racer Synth 10W-30",
        brand_family="HP Racer",
        segment="2W Motorcycle (BS-VI)",
        pack_size_label="900 mL Bottle",
        liters_per_unit=0.9,
        margin_pct=28.5,
        asp_inr_per_liter=465.0,
        tier="High-Margin Focus",
        viscosity_or_spec="API SN / JASO MA2",
        description="Fully synthetic 4-stroke motorcycle oil engineered for BS-VI thermal load and smooth wet-clutch shift.",
    ),
    LubeSKU(
        sku_id="HP-RACER-SKUTEX-10W30",
        name="HP Racer Skutex 10W-30",
        brand_family="HP Racer",
        segment="2W Scooter (Automatic)",
        pack_size_label="800 mL Bottle",
        liters_per_unit=0.8,
        margin_pct=24.0,
        asp_inr_per_liter=410.0,
        tier="High-Margin Focus",
        viscosity_or_spec="API SL / JASO MB",
        description="Low-friction dry-clutch gearless scooter formulation for urban stop-and-go commuter fleets.",
    ),
    LubeSKU(
        sku_id="HP-MILCY-TURBO-GEN6",
        name="HP Milcy Turbo Gen6 15W-40",
        brand_family="HP Milcy",
        segment="Commercial Vehicle (BS-VI HD)",
        pack_size_label="15 L Bucket",
        liters_per_unit=15.0,
        margin_pct=22.5,
        asp_inr_per_liter=345.0,
        tier="High-Margin Focus",
        viscosity_or_spec="API CK-4 / ACEA E9",
        description="Extended-drain heavy-duty diesel oil for highway prime movers, tippers, and BS-VI SCR trucks.",
    ),
    LubeSKU(
        sku_id="HP-MILCY-CNG-15W40",
        name="HP Milcy CNG 15W-40",
        brand_family="HP Milcy",
        segment="3W / Bus CNG Fleet",
        pack_size_label="5 L Can",
        liters_per_unit=5.0,
        margin_pct=21.0,
        asp_inr_per_liter=325.0,
        tier="Core Volume",
        viscosity_or_spec="API CF / Low-Ash CNG",
        description="Low-sulphated-ash gas engine oil controlling valve-seat recession in city buses and CNG autos.",
    ),
    LubeSKU(
        sku_id="HP-LAAL-GHODA-20W40",
        name="HP Laal Ghoda 20W-40",
        brand_family="HP Laal Ghoda",
        segment="Tractor & Legacy Diesel",
        pack_size_label="7.5 L Bucket",
        liters_per_unit=7.5,
        margin_pct=13.5,
        asp_inr_per_liter=255.0,
        tier="Core Volume",
        viscosity_or_spec="API CF-4 / Multi-Grade",
        description="Trusted rural & legacy diesel workhorse grade; prone to urban overstock where fleets upgrade to BS-VI.",
    ),
    LubeSKU(
        sku_id="HP-NEOSYNTH-0W20",
        name="HP Neosynth FuturX 0W-20",
        brand_family="HP Neosynth",
        segment="Passenger Car (BS-VI / Hybrid)",
        pack_size_label="3.5 L Can",
        liters_per_unit=3.5,
        margin_pct=31.0,
        asp_inr_per_liter=590.0,
        tier="High-Margin Focus",
        viscosity_or_spec="API SP / ILSAC GF-6A",
        description="Ultra-low viscosity fully synthetic PCMO protecting turbocharged GDI and hybrid passenger cars.",
    ),
    LubeSKU(
        sku_id="HP-ENKLO-68",
        name="HP Enklo 68",
        brand_family="HP Enklo",
        segment="Industrial Hydraulic",
        pack_size_label="210 L Drum",
        liters_per_unit=210.0,
        margin_pct=19.0,
        asp_inr_per_liter=240.0,
        tier="Core Volume",
        viscosity_or_spec="ISO VG 68 / DIN 51524 HLP",
        description="Flagship anti-wear hydraulic fluid for CNC shops, injection molders, and construction excavators.",
    ),
    LubeSKU(
        sku_id="HP-EV-TRANS-FLUID",
        name="HP EV Transmission Fluid",
        brand_family="HP EV & Hybrid",
        segment="EV e-Axle & Reduction Gear",
        pack_size_label="1 L Bottle",
        liters_per_unit=1.0,
        margin_pct=34.5,
        asp_inr_per_liter=740.0,
        tier="Emerging EV/Thermal",
        viscosity_or_spec="Low-Conductivity e-Drive",
        description="Dielectric e-mobility transmission oil protecting high-RPM copper windings and helical reduction gears.",
    ),
    LubeSKU(
        sku_id="HP-EV-KOOLGARD-OAT",
        name="HP EV Koolgard OAT",
        brand_family="HP EV & Hybrid",
        segment="EV Battery Thermal Coolant",
        pack_size_label="5 L Can",
        liters_per_unit=5.0,
        margin_pct=32.0,
        asp_inr_per_liter=480.0,
        tier="Emerging EV/Thermal",
        viscosity_or_spec="Silicate/Phosphate-Free OAT",
        description="Organic acid technology indirect battery thermal management coolant for e-buses, e-3Ws, and EV cars.",
    ),
    LubeSKU(
        sku_id="HP-HYTHERM-DIELECTRIC",
        name="HP Hytherm Thermal (DC Immersion)",
        brand_family="HP Hytherm",
        segment="Data Center & Industrial Cooling",
        pack_size_label="210 L Drum",
        liters_per_unit=210.0,
        margin_pct=36.0,
        asp_inr_per_liter=680.0,
        tier="Emerging EV/Thermal",
        viscosity_or_spec="High-Flash Synthetic Dielectric",
        description="Synthetic single-phase heat-transfer & immersion thermal fluid line extending HP Hytherm to GPU racks.",
    ),
]

SKU_MAP: Dict[str, LubeSKU] = {s.sku_id: s for s in SKUS}


DISTRICTS: List[DistrictCluster] = [
    DistrictCluster(
        "PUNE", "Pune (Chakan-Pimpri)", "Maharashtra", "West", "MAZGAON", 18.52, 73.86,
        "Sahyadri Lube Distributors", 420, 14.2, 11.5, 16.8, 1.22, 1.42, 185.0,
        ["2W Hub", "Auto OEM", "EV Fleet", "Data Center"],
    ),
    DistrictCluster(
        "SURAT", "Surat (Hazira-Sachin)", "Gujarat", "West", "SILVASSA", 21.17, 72.83,
        "Tapi Industrial Lubes", 315, 11.4, 15.8, 9.2, 1.38, 1.48, 22.0,
        ["Heavy Freight", "Textile & Chem Hydraulic", "CNG Fleet"],
    ),
    DistrictCluster(
        "NASHIK", "Nashik (Sinnar-Igatpuri)", "Maharashtra", "West", "MAZGAON", 19.99, 73.79,
        "Godavari Petro & Lube", 230, 12.6, 10.2, 7.4, 1.16, 1.18, 8.0,
        ["Agri-Auto Mix", "2W Commuter", "Highway NH-60"],
    ),
    DistrictCluster(
        "AHMEDABAD", "Ahmedabad (Sanand)", "Gujarat", "West", "SILVASSA", 23.02, 72.57,
        "Sabarmati Fleet Solutions", 380, 13.0, 13.4, 14.5, 1.28, 1.36, 55.0,
        ["PV Hub", "EV Assembly", "CNG Urban"],
    ),
    DistrictCluster(
        "NAGPUR", "Nagpur (MIHAN)", "Maharashtra", "West", "SILVASSA", 21.15, 79.09,
        "Vidarbha Highway Lubes", 265, 9.8, 17.6, 6.8, 1.46, 1.12, 18.0,
        ["Zero-Mile Freight", "Mining Tipper", "NH-44 Hub"],
    ),
    DistrictCluster(
        "BENGALURU", "Bengaluru (Peenya-Whitefield)", "Karnataka", "South", "ENNORE", 12.97, 77.59,
        "Deccan Mobility Lubes", 510, 15.5, 10.8, 24.4, 1.18, 1.38, 340.0,
        ["EV 2W/3W Capital", "Data Center Cluster", "PCMO Synth"],
    ),
    DistrictCluster(
        "CHENNAI", "Chennai (Sriperumbudur-Oragadam)", "Tamil Nadu", "South", "ENNORE", 13.08, 80.27,
        "Coromandel Lube Logistics", 445, 11.9, 13.9, 14.0, 1.30, 1.49, 260.0,
        ["Auto/Hydraulic Core", "Port Freight", "AI/Cloud DC Hub"],
    ),
    DistrictCluster(
        "HOSUR", "Hosur (Krishnagiri Belt)", "Tamil Nadu", "South", "ENNORE", 12.74, 77.83,
        "Cauvery Auto Distributors", 195, 18.4, 9.4, 21.6, 1.14, 1.34, 12.0,
        ["2W Manufacturing", "EV e-Axle Surge", "CNC Hydraulic"],
    ),
    DistrictCluster(
        "HYDERABAD", "Hyderabad (Patancheru-ORR)", "Telangana", "South", "ENNORE", 17.39, 78.49,
        "Bhagyanagar Lube Corp", 390, 14.0, 12.2, 15.2, 1.24, 1.35, 290.0,
        ["Pharma Hydraulics", "Hyperscale DC", "2W/PV Synth"],
    ),
    DistrictCluster(
        "VIJAYAWADA", "Vijayawada (NH-16 Corridor)", "Andhra Pradesh", "South", "ENNORE", 16.51, 80.65,
        "Krishna Delta Lubes", 210, 10.6, 16.2, 5.9, 1.41, 1.05, 10.0,
        ["Coastal Freight", "Agri Tractor", "2W Bazaar"],
    ),
    DistrictCluster(
        "BHIWADI", "Bhiwadi-Gurugram (NCR)", "Haryana", "North", "BAHADURGARH", 28.21, 76.86,
        "Aravalli Commercial Lubes", 470, 13.8, 16.5, 18.9, 1.44, 1.45, 165.0,
        ["NCR E-Commerce Fleet", "CNG/EV Last-Mile", "Heavy Auto"],
    ),
    DistrictCluster(
        "JAIPUR", "Jaipur (NH-48 / VKI)", "Rajasthan", "North", "BAHADURGARH", 26.91, 75.79,
        "Rajputana Petro Supply", 290, 12.4, 14.8, 8.7, 1.36, 1.16, 28.0,
        ["Stone/Quarry HD", "NH-48 Corridor", "2W Semi-Urban"],
    ),
    DistrictCluster(
        "LUDHIANA", "Ludhiana (GT Road Belt)", "Punjab", "North", "BAHADURGARH", 30.90, 75.86,
        "Doaba Agro & Auto Lubes", 310, 11.2, 12.9, 6.2, 1.25, 1.30, 6.0,
        ["Tractor Seasonal Peak", "Light Engg Hydraulic", "2W Rural"],
    ),
    DistrictCluster(
        "LUCKNOW", "Lucknow (NH-27 / Amausi)", "Uttar Pradesh", "North", "BAHADURGARH", 26.85, 80.95,
        "Awadh Mobility Distributors", 340, 16.9, 11.4, 17.5, 1.20, 1.02, 24.0,
        ["High 2W + e-3W Density", "CNG City Fleet", "Bazaar Retail"],
    ),
    DistrictCluster(
        "INDORE", "Indore (Pithampur SEZ)", "Madhya Pradesh", "West", "SILVASSA", 22.72, 75.86,
        "Malwa Fleet & Industrial", 275, 13.1, 14.0, 9.6, 1.32, 1.29, 32.0,
        ["Central India Freight", "Pithampur OEM", "2W/Agri Blend"],
    ),
    DistrictCluster(
        "JAMSHEDPUR", "Jamshedpur-Raipur Mining Arc", "Jharkhand", "East", "KOLKATA", 22.80, 86.20,
        "Singhbhum Heavy Lubes", 240, 8.9, 18.4, 4.5, 1.35, 1.46, 8.0,
        ["Mining Excavator", "Steel Mill Hydraulic", "Heavy Tipper"],
    ),
]

DISTRICT_MAP: Dict[str, DistrictCluster] = {d.district_id: d for d in DISTRICTS}


OEM_FITMENT_CATALOG: List[dict] = [
    {
        "asset_id": "2W-PULSAR-N160",
        "category": "2-Wheeler Motorcycle",
        "vehicle_model": "Bajaj Pulsar N160 / Apache RTR 160 4V (BS-VI)",
        "usage_profile": "High-RPM urban + highway commute",
        "recommended_sku_id": "HP-RACER-SYNTH-10W30",
        "recommended_qty_units": 1,
        "drain_interval_km": 5000,
        "mechanic_reward_pts": 45,
        "technical_rationale": "BS-VI catalytic converter compatibility + JASO MA2 wet-clutch friction retention at >115°C sump temperatures.",
    },
    {
        "asset_id": "2W-ACTIVA-6G",
        "category": "2-Wheeler Scooter",
        "vehicle_model": "Honda Activa 6G / TVS Jupiter 125 (BS-VI)",
        "usage_profile": "Stop-and-go city & delivery gig fleet",
        "recommended_sku_id": "HP-RACER-SKUTEX-10W30",
        "recommended_qty_units": 1,
        "drain_interval_km": 4000,
        "mechanic_reward_pts": 35,
        "technical_rationale": "JASO MB low-friction additive package cuts CVT engine drag and prevents thermal thickening in city traffic.",
    },
    {
        "asset_id": "CV-TATA-PRIMA-BS6",
        "category": "Heavy Commercial Vehicle",
        "vehicle_model": "Tata Prima 5530.S / Ashok Leyland AVTR 4825 (BS-VI)",
        "usage_profile": "Long-haul NH freight (800+ km/day)",
        "recommended_sku_id": "HP-MILCY-TURBO-GEN6",
        "recommended_qty_units": 2,
        "drain_interval_km": 45000,
        "mechanic_reward_pts": 280,
        "technical_rationale": "Low-SAPS API CK-4 protects DPF & SCR after-treatment while holding soot in suspension across 45,000 km drains.",
    },
    {
        "asset_id": "3W-CNG-AUTO",
        "category": "3-Wheeler / City CNG",
        "vehicle_model": "Bajaj RE Compact CNG / Piaggio Ape City CNG",
        "usage_profile": "14-hr urban passenger duty",
        "recommended_sku_id": "HP-MILCY-CNG-15W40",
        "recommended_qty_units": 1,
        "drain_interval_km": 6000,
        "mechanic_reward_pts": 65,
        "technical_rationale": "Controlled sulfated ash minimizes combustion chamber deposits and protects hot exhaust valves in CNG cycles.",
    },
    {
        "asset_id": "TRACTOR-MAHINDRA-575",
        "category": "Tractor / Agri Equipment",
        "vehicle_model": "Mahindra 575 DI / Swaraj 744 FE",
        "usage_profile": "Kharif/Rabi ploughing & haulage",
        "recommended_sku_id": "HP-LAAL-GHODA-20W40",
        "recommended_qty_units": 1,
        "drain_interval_km": 300,
        "mechanic_reward_pts": 55,
        "technical_rationale": "High TBN reserve neutralizes sulfur & dust contamination during continuous low-gear PTO tillage.",
    },
    {
        "asset_id": "PV-CRETA-NEXON-BS6",
        "category": "Passenger Car (Turbo / Hybrid)",
        "vehicle_model": "Hyundai Creta Turbo / Maruti Grand Vitara Hybrid",
        "usage_profile": "Mixed metro + expressway",
        "recommended_sku_id": "HP-NEOSYNTH-0W20",
        "recommended_qty_units": 1,
        "drain_interval_km": 10000,
        "mechanic_reward_pts": 110,
        "technical_rationale": "API SP LSPI protection for downsized turbo GDI engines with cold-start fuel economy gains.",
    },
    {
        "asset_id": "EV-ATHER-TATA-FLEET",
        "category": "Electric 2W/3W/LCV Fleet",
        "vehicle_model": "Tata Ace EV / Euler HiLoad / Ather Fleet e-Drive",
        "usage_profile": "High-torque last-mile e-commerce delivery",
        "recommended_sku_id": "HP-EV-TRANS-FLUID",
        "recommended_qty_units": 2,
        "drain_interval_km": 30000,
        "mechanic_reward_pts": 140,
        "technical_rationale": "High dielectric breakdown strength + copper-corrosion inhibition for e-motor-integrated reduction gearboxes.",
    },
    {
        "asset_id": "EV-E-BUS-THERMAL",
        "category": "Electric Bus / Battery Pack",
        "vehicle_model": "Olectra / JBM E-Bus & LCV Battery Chiller Loop",
        "usage_profile": "Fast-charge thermal cycling (42°C ambient)",
        "recommended_sku_id": "HP-EV-KOOLGARD-OAT",
        "recommended_qty_units": 3,
        "drain_interval_km": 60000,
        "mechanic_reward_pts": 160,
        "technical_rationale": "Silicate-free OAT formulation stabilizes aluminum cold-plate conductivity without gelation.",
    },
    {
        "asset_id": "IND-CNC-EXCAVATOR",
        "category": "Industrial Hydraulic / Mining",
        "vehicle_model": "JCB 3DX / Ace CNC Press Shop (350 bar)",
        "usage_profile": "2-shift continuous factory / quarry",
        "recommended_sku_id": "HP-ENKLO-68",
        "recommended_qty_units": 1,
        "drain_interval_km": 2500,
        "mechanic_reward_pts": 320,
        "technical_rationale": "Superior hydrolytic stability and Vickers vane-pump wear protection under high-pressure shock loads.",
    },
    {
        "asset_id": "DC-IMMERSION-RACK",
        "category": "Data Center / AI GPU Cooling",
        "vehicle_model": "40kW Single-Phase Immersion AI Server Tank / HV Transformer",
        "usage_profile": "24x7 continuous PUE < 1.15 thermal loop",
        "recommended_sku_id": "HP-HYTHERM-DIELECTRIC",
        "recommended_qty_units": 2,
        "drain_interval_km": 40000,
        "mechanic_reward_pts": 450,
        "technical_rationale": "High flash point synthetic hydrocarbon with ultra-low moisture uptake for server immersion & thermal transfer.",
    },
]


def catalog_summary() -> dict:
    return {
        "plants": [asdict(p) for p in BLENDING_PLANTS],
        "skus": [asdict(s) for s in SKUS],
        "districts": [asdict(d) for d in DISTRICTS],
        "oem_fitments": OEM_FITMENT_CATALOG,
    }
