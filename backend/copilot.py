"""Connected Workshop & Mechanic Copilot + Fleet Oil-Condition & EV-Thermal RUL Engine + Live Restock State."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Optional, Tuple
from uuid import uuid4

from backend.catalog import DISTRICT_MAP, OEM_FITMENT_CATALOG, SKU_MAP


class WorkshopCopilotState:
    """In-memory live operational state connecting mechanics, fleet telemetry, and distributor pre-positioning."""

    def __init__(self) -> None:
        self.restock_orders: List[dict] = [
            {
                "order_id": "ORD-8841",
                "created_at": "Today, 09:42 IST",
                "workshop_name": "Shree Ganesh Auto Care",
                "mechanic_name": "Rajesh Kulkarni",
                "district_id": "PUNE",
                "district_name": "Pune (Chakan-Pimpri)",
                "distributor_name": "Sahyadri Lube Distributors",
                "sku_id": "HP-RACER-SYNTH-10W30",
                "sku_name": "HP Racer Synth 10W-30",
                "qty_cases": 18,
                "volume_kl": 0.32,
                "order_value_inr": 148800,
                "channel": "WhatsApp 1-Tap Bot",
                "status": "DISPATCH_QUEUED",
            },
            {
                "order_id": "ORD-8842",
                "created_at": "Today, 11:15 IST",
                "workshop_name": "NH-48 Guru Nanak Diesel Point",
                "mechanic_name": "Harpreet Singh",
                "district_id": "BHIWADI",
                "district_name": "Bhiwadi-Gurugram (NCR)",
                "distributor_name": "Aravalli Commercial Lubes",
                "sku_id": "HP-MILCY-TURBO-GEN6",
                "sku_name": "HP Milcy Turbo Gen6 15W-40",
                "qty_cases": 24,
                "volume_kl": 0.72,
                "order_value_inr": 248400,
                "channel": "Workshop PWA",
                "status": "DISPATCH_QUEUED",
            },
            {
                "order_id": "ORD-8843",
                "created_at": "Today, 14:08 IST",
                "workshop_name": "Whitefield e-Mobility Fleet Hub",
                "mechanic_name": "Karthik Gowda",
                "district_id": "BENGALURU",
                "district_name": "Bengaluru (Peenya-Whitefield)",
                "distributor_name": "Deccan Mobility Lubes",
                "sku_id": "HP-EV-TRANS-FLUID",
                "sku_name": "HP EV Transmission Fluid",
                "qty_cases": 15,
                "volume_kl": 0.30,
                "order_value_inr": 222000,
                "channel": "Fleet Auto-Trigger",
                "status": "APPROVED",
            },
        ]
        self.approved_transfers: List[dict] = []

        self.fleet_assets: List[dict] = [
            {
                "fleet_unit_id": "MH-14-CV-4419",
                "operator": "Western Express Freight (18 Trucks)",
                "district_id": "PUNE",
                "asset_type": "BS-VI Heavy Duty Prime Mover",
                "sku_id": "HP-MILCY-TURBO-GEN6",
                "current_km": 41200,
                "base_drain_km": 45000,
                "idle_time_pct": 22,
                "avg_ambient_c": 37,
                "load_factor_pct": 88,
                "soot_or_dielectric_stress": "Elevated Soot (1.8%)",
            },
            {
                "fleet_unit_id": "KA-01-EV-9021",
                "operator": "Deccan Last-Mile e-Cargo (45 e-Vans)",
                "district_id": "BENGALURU",
                "asset_type": "EV Reduction Gear & Battery Chiller",
                "sku_id": "HP-EV-TRANS-FLUID",
                "current_km": 26800,
                "base_drain_km": 30000,
                "idle_time_pct": 12,
                "avg_ambient_c": 34,
                "load_factor_pct": 84,
                "soot_or_dielectric_stress": "Dielectric Drift (-6%)",
            },
            {
                "fleet_unit_id": "TN-11-DC-0401",
                "operator": "Coromandel AI Cloud Campus (Pod B)",
                "district_id": "CHENNAI",
                "asset_type": "40kW Immersion Server Tank (24 Racks)",
                "sku_id": "HP-HYTHERM-DIELECTRIC",
                "current_km": 35400,
                "base_drain_km": 40000,
                "idle_time_pct": 0,
                "avg_ambient_c": 41,
                "load_factor_pct": 93,
                "soot_or_dielectric_stress": "TAN 0.08 mgKOH/g (Watch)",
            },
            {
                "fleet_unit_id": "DL-1L-CNG-772",
                "operator": "NCR Metro Feeder CNG Fleet (32 Buses)",
                "district_id": "BHIWADI",
                "asset_type": "BS-VI CNG City Bus",
                "sku_id": "HP-MILCY-CNG-15W40",
                "current_km": 5200,
                "base_drain_km": 6000,
                "idle_time_pct": 34,
                "avg_ambient_c": 39,
                "load_factor_pct": 82,
                "soot_or_dielectric_stress": "Nitration Watch",
            },
            {
                "fleet_unit_id": "GJ-05-IND-310",
                "operator": "Hazira Textile & CNC Press Works",
                "district_id": "SURAT",
                "asset_type": "350-Bar Hydraulic Press Bank",
                "sku_id": "HP-ENKLO-68",
                "current_km": 1720,
                "base_drain_km": 2500,
                "idle_time_pct": 8,
                "avg_ambient_c": 38,
                "load_factor_pct": 76,
                "soot_or_dielectric_stress": "Nominal Moisture (<150 ppm)",
            },
        ]

    def match_fitment(self, asset_id: Optional[str] = None, query: Optional[str] = None) -> dict:
        if asset_id:
            for item in OEM_FITMENT_CATALOG:
                if item["asset_id"] == asset_id:
                    return self._hydrate_fitment(item)
        if query:
            q = query.lower().strip()
            for item in OEM_FITMENT_CATALOG:
                hay = f"{item['vehicle_model']} {item['category']} {item['usage_profile']}".lower()
                if any(tok in hay for tok in q.split() if len(tok) > 1):
                    return self._hydrate_fitment(item)
        return self._hydrate_fitment(OEM_FITMENT_CATALOG[0])

    def _hydrate_fitment(self, item: dict) -> dict:
        sku = SKU_MAP[item["recommended_sku_id"]]
        return {
            **item,
            "sku_name": sku.name,
            "brand_family": sku.brand_family,
            "pack_size_label": sku.pack_size_label,
            "viscosity_or_spec": sku.viscosity_or_spec,
            "asp_inr_per_liter": sku.asp_inr_per_liter,
            "liters_per_unit": sku.liters_per_unit,
            "margin_pct": sku.margin_pct,
        }

    def create_restock_order(
        self,
        district_id: str,
        sku_id: str,
        qty_cases: int,
        workshop_name: str,
        mechanic_name: str,
        channel: str = "WhatsApp 1-Tap Bot",
    ) -> dict:
        dist = DISTRICT_MAP.get(district_id, DISTRICT_MAP["PUNE"])
        sku = SKU_MAP.get(sku_id, SKU_MAP["HP-RACER-SYNTH-10W30"])
        qty_cases = max(1, min(200, int(qty_cases)))

        # Standardize case/drum volume realistically: small packs 20L/case, buckets/drums 1x pack
        case_liters = 20.0 if sku.liters_per_unit <= 5.0 else sku.liters_per_unit
        volume_kl = round((qty_cases * case_liters) / 1000.0, 2)
        order_value_inr = int(round(volume_kl * 1000.0 * sku.asp_inr_per_liter))

        order = {
            "order_id": f"ORD-{uuid4().hex[:4].upper()}",
            "created_at": datetime.now().strftime("Today, %H:%M IST"),
            "workshop_name": workshop_name.strip() or "Partner Workshop",
            "mechanic_name": mechanic_name.strip() or "Lead Mechanic",
            "district_id": dist.district_id,
            "district_name": dist.name,
            "distributor_name": dist.distributor_name,
            "sku_id": sku.sku_id,
            "sku_name": sku.name,
            "qty_cases": qty_cases,
            "volume_kl": max(0.15, volume_kl),
            "order_value_inr": order_value_inr,
            "channel": channel,
            "status": "DISPATCH_QUEUED",
        }
        self.restock_orders.insert(0, order)
        return order

    def approve_restock_order(self, order_id: str) -> Optional[dict]:
        for o in self.restock_orders:
            if o["order_id"] == order_id:
                o["status"] = "APPROVED"
                return o
        return None

    def approve_preposition_transfer(
        self,
        district_id: str,
        sku_id: str,
        transfer_kl: float,
        plant_id: str,
    ) -> dict:
        dist = DISTRICT_MAP[district_id]
        sku = SKU_MAP[sku_id]
        transfer = {
            "transfer_id": f"TRF-{uuid4().hex[:4].upper()}",
            "created_at": datetime.now().strftime("Today, %H:%M IST"),
            "plant_id": plant_id,
            "district_id": district_id,
            "district_name": dist.name,
            "distributor_name": dist.distributor_name,
            "sku_id": sku_id,
            "sku_name": sku.name,
            "transfer_kl": round(float(transfer_kl), 2),
            "status": "SCHEDULED_FROM_PLANT",
        }
        self.approved_transfers.insert(0, transfer)
        return transfer

    def live_restock_boosts(self) -> Dict[Tuple[str, str], float]:
        boosts: Dict[Tuple[str, str], float] = {}
        for o in self.restock_orders:
            # Count newly triggered workshop orders toward immediate week demand sensing
            if o["order_id"] not in ("ORD-8841", "ORD-8842", "ORD-8843"):
                key = (o["district_id"], o["sku_id"])
                boosts[key] = boosts.get(key, 0.0) + float(o["volume_kl"])
        return boosts

    def compute_fleet_health(self) -> List[dict]:
        """Calculates predictive Remaining Useful Oil Life (RUL %) & proactive drum pre-positioning triggers."""
        results: List[dict] = []
        for f in self.fleet_assets:
            sku = SKU_MAP[f["sku_id"]]
            dist = DISTRICT_MAP[f["district_id"]]
            # Stress-weighted effective wear factor
            stress_factor = (
                1.0
                + (f["idle_time_pct"] / 100.0) * 0.35
                + max(0, f["avg_ambient_c"] - 30) * 0.012
                + max(0, f["load_factor_pct"] - 70) * 0.008
            )
            effective_used = f["current_km"] * stress_factor
            rul_pct = max(4.0, min(95.0, round((1.0 - effective_used / f["base_drain_km"]) * 100.0, 1)))
            days_to_service = max(2, int(round((rul_pct / 100.0) * 42)))

            if rul_pct <= 14.0:
                urgency = "SERVICE_DUE_7D"
                recommended_action = f"Trigger WhatsApp fleet pit-stop + lock {sku.name} drum at {dist.distributor_name}"
            elif rul_pct <= 28.0:
                urgency = "PREBOOK_STOCK"
                recommended_action = f"Pre-book next service slot in {days_to_service}d; auto-reserve inventory"
            else:
                urgency = "NOMINAL"
                recommended_action = "Continuous telemetry tracking; no action needed"

            results.append({
                **f,
                "sku_name": sku.name,
                "district_name": dist.name,
                "distributor_name": dist.distributor_name,
                "stress_factor": round(stress_factor, 2),
                "rul_pct": rul_pct,
                "days_to_service": days_to_service,
                "urgency": urgency,
                "recommended_action": recommended_action,
            })

        results.sort(key=lambda x: x["rul_pct"])
        return results
