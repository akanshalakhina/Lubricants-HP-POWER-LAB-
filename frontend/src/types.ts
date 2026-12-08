export interface BlendingPlant {
  id: string;
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export interface LubeSKU {
  sku_id: string;
  name: string;
  brand_family: string;
  segment: string;
  pack_size_label: string;
  liters_per_unit: number;
  margin_pct: number;
  asp_inr_per_liter: number;
  tier: string;
  viscosity_or_spec: string;
  description: string;
}

export interface ScenarioDef {
  id: string;
  label: string;
  summary: string;
}

export interface OEMFitment {
  asset_id: string;
  category: string;
  vehicle_model: string;
  usage_profile: string;
  recommended_sku_id: string;
  recommended_qty_units: number;
  drain_interval_km: number;
  mechanic_reward_pts: number;
  technical_rationale: string;
  sku_name?: string;
  brand_family?: string;
  pack_size_label?: string;
  viscosity_or_spec?: string;
  asp_inr_per_liter?: number;
  margin_pct?: number;
}

export interface CatalogResponse {
  plants: BlendingPlant[];
  skus: LubeSKU[];
  scenarios: ScenarioDef[];
  oem_fitments: OEMFitment[];
}

export interface DistrictSummary {
  district_id: string;
  name: string;
  state: string;
  region: string;
  lat: number;
  lon: number;
  primary_plant_id: string;
  distributor_name: string;
  active_workshops: number;
  ev_penetration_pct: number;
  data_center_mw_pipeline: number;
  critical_skus: number;
  preposition_skus: number;
  overstock_skus: number;
  forecast_6w_kl: number;
  at_risk_margin_lakhs: number;
  profile_tags: string[];
}

export interface ForecastRecord {
  district_id: string;
  district_name: string;
  state: string;
  region: string;
  distributor_name: string;
  plant_id: string;
  plant_name: string;
  lead_days: number;
  sku_id: string;
  sku_name: string;
  brand_family: string;
  tier: string;
  margin_pct: number;
  asp_inr_per_liter: number;
  on_hand_kl: number;
  in_transit_kl: number;
  trailing_4w_avg_kl: number;
  reactive_baseline_weekly_kl: number;
  forecast_weekly_kl: number[];
  forecast_4w_kl: number;
  forecast_6w_kl: number;
  days_of_cover: number;
  stockout_prob_pct: number;
  preposition_kl: number;
  reactive_shortfall_kl: number;
  at_risk_margin_inr: number;
  overstock_kl: number;
  overstock_capital_inr: number;
  status: 'CRITICAL_STOCKOUT' | 'PREPOSITION_NOW' | 'OVERSTOCK_CAPITAL' | 'HEALTHY';
  live_copilot_boost_kl: number;
  history_tail_kl: number[];
}

export interface ApprovedTransfer {
  transfer_id: string;
  created_at: string;
  plant_id: string;
  district_id: string;
  district_name: string;
  distributor_name: string;
  sku_id: string;
  sku_name: string;
  transfer_kl: number;
  status: string;
}

export interface ForecastResponse {
  scenario: ScenarioDef;
  diagnostics: {
    model_name: string;
    training_rows: number;
    holdout_weeks: number;
    holdout_wmape_pct: number;
    holdout_mae_kl: number;
  };
  kpis: {
    total_6w_forecast_kl: number;
    at_risk_skus_count: number;
    critical_skus_count: number;
    protected_margin_lakhs: number;
    trapped_capital_lakhs: number;
    recommended_preposition_kl: number;
  };
  district_summaries: DistrictSummary[];
  priority_prepositions: ForecastRecord[];
  overstock_rebalances: ForecastRecord[];
  all_records: ForecastRecord[];
  approved_transfers: ApprovedTransfer[];
}

export interface MicroMarketPincode {
  pincode: string;
  locality: string;
  district_id: string;
  district_name: string;
  state: string;
  region: string;
  distributor_name: string;
  primary_plant_name: string;
  archetype: string;
  registered_vehicles_2w_3w: number;
  commercial_fleet_daily_transits: number;
  independent_workshops: number;
  current_hpcl_coverage_pct: number;
  competitor_share_pct: number;
  ev_fleet_units: number;
  data_center_mw: number;
  nearest_distributor_km: number;
  starter_bundle_kl: number;
  projected_monthly_margin_inr: number;
  why_hidden_signal: string;
  opportunity_score: number;
  sku_details: {
    sku_id: string;
    name: string;
    tier: string;
    margin_pct: number;
    pack: string;
  }[];
}

export interface MicroMarketResponse {
  summary: {
    untapped_pincodes_count: number;
    unmapped_workshops_count: number;
    avg_hpcl_coverage_pct: number;
    projected_monthly_margin_lakhs: number;
  };
  archetypes: string[];
  pincodes: MicroMarketPincode[];
}

export interface RestockOrder {
  order_id: string;
  created_at: string;
  workshop_name: string;
  mechanic_name: string;
  district_id: string;
  district_name: string;
  distributor_name: string;
  sku_id: string;
  sku_name: string;
  qty_cases: number;
  volume_kl: number;
  order_value_inr: number;
  channel: string;
  status: string;
}

export interface FleetHealthItem {
  fleet_unit_id: string;
  operator: string;
  district_id: string;
  district_name: string;
  distributor_name: string;
  asset_type: string;
  sku_id: string;
  sku_name: string;
  current_km: number;
  base_drain_km: number;
  idle_time_pct: number;
  avg_ambient_c: number;
  load_factor_pct: number;
  soot_or_dielectric_stress: string;
  stress_factor: number;
  rul_pct: number;
  days_to_service: number;
  urgency: 'SERVICE_DUE_7D' | 'PREBOOK_STOCK' | 'NOMINAL';
  recommended_action: string;
}

export interface CopilotStateResponse {
  fitment: OEMFitment;
  restock_orders: RestockOrder[];
  fleet_health: FleetHealthItem[];
  approved_transfers: ApprovedTransfer[];
}

export interface ImpactResponse {
  national: {
    volume_tmt: number;
    loss_pct: number;
    realisation_inr_per_l: number;
    lost_million_litres: number;
    revenue_at_stake_cr: number;
    assumptions: string[];
  };
  pilot: {
    inputs: { capture_pct: number; rebalance_pct: number };
    network: {
      district_sku_pairs: number;
      critical_pairs: number;
      preposition_pairs: number;
      margin_exposed_lakhs: number;
      trapped_capital_lakhs: number;
    };
    outcome: {
      margin_protected_lakhs: number;
      cash_freed_lakhs: number;
      stockouts_avoided: number;
      stockout_reduction_pct: number;
    };
    note: string;
  };
}

export interface ActivityEvent {
  id: number;
  created_ts: string;
  kind: 'restock' | 'approve' | 'transfer' | string;
  message: string;
}


// ---------------------------------------------------------------------------
// Decision intelligence (v3)
// ---------------------------------------------------------------------------
export type MethodKey = 'ml' | 'reactive' | 'ma4' | 'naive';

export interface MethodStats {
  wmape_pct: number;
  bias_pct: number;
  short_shelf_rate_pct: number;
}

export interface DriverGroup {
  driver: string;
  share_pct: number;
  features: { feature: string; share_pct: number }[];
}

export interface BacktestResponse {
  pair_4w_rel_error_std_pct: number;
  design: {
    origins: number[];
    horizon_weeks: number;
    pairs: number;
    forecasts_scored: number;
    method: string;
    short_shelf_definition: string;
  };
  methods: Record<MethodKey, string>;
  overall: Record<MethodKey, MethodStats>;
  by_horizon: ({ horizon: string } & Record<MethodKey, number>)[];
  by_tier: {
    tier: string;
    ml_wmape_pct: number;
    reactive_wmape_pct: number;
    ml_short_pct: number;
    reactive_short_pct: number;
  }[];
  chart: { week: string; actual: number; ml?: number; reactive?: number; naive?: number }[];
  headline: {
    ml_wmape_pct: number;
    reactive_wmape_pct: number;
    error_reduction_pct: number;
    ml_short_shelf_pct: number;
    reactive_short_shelf_pct: number;
  };
  global_drivers: DriverGroup[];
}

export interface ExplainResponse {
  district_id: string;
  sku_id: string;
  district_name: string;
  sku_name: string;
  status: string;
  reactive_plan_kl: number;
  gap_vs_reactive_pct: number;
  days_of_cover: number;
  lead_days: number;
  preposition_kl: number;
  w1_forecast_kl: number;
  peer_median_kl: number;
  contributions: { driver: string; effect_kl: number }[];
  band: { week: string; p10: number; p50: number; p90: number }[];
  narrative: string;
  action: string;
  global_drivers: DriverGroup[];
  method_note: string;
}

export interface AlertResponse {
  to: string;
  channel: string;
  message: string;
  explanation: ExplainResponse;
}

export interface TwinPolicyStats {
  label: string;
  demand_kl: number;
  served_kl: number;
  lost_kl: number;
  lost_kl_p10: number;
  lost_kl_p90: number;
  fill_rate_pct: number;
  fill_rate_p10: number;
  stockout_pair_weeks: number;
  lost_margin_lakhs: number;
  lost_revenue_lakhs: number;
  avg_inventory_kl: number;
  shipped_kl: number;
}

export interface TwinCell {
  stock: number;
  lost: number;
  stockout_skus: number;
}

export interface TwinResponse {
  scenario: string;
  horizon_weeks: number;
  runs: number;
  service_level_pct: number;
  policies: { reactive: TwinPolicyStats; lubepulse: TwinPolicyStats };
  delta: {
    fill_rate_pts: number;
    lost_kl_avoided: number;
    lost_sales_reduction_pct: number;
    margin_saved_lakhs: number;
    revenue_saved_lakhs: number;
    stockout_weeks_avoided: number;
    inventory_change_pct: number;
  };
  weekly: {
    week: string;
    demand: number;
    lost_reactive: number;
    lost_lubepulse: number;
    stock_reactive: number;
    stock_lubepulse: number;
  }[];
  timeline: { district_id: string; week: number; demand_kl: number; reactive: TwinCell; lubepulse: TwinCell }[];
  districts: { district_id: string; name: string; lost_reactive_kl: number; lost_lubepulse_kl: number }[];
  sigma_by_week_pct: number[];
  assumptions: string[];
}

export interface OptimizeFlow {
  plant_id: string;
  district_id: string;
  district_name: string;
  kl: number;
  km: number;
  lead_days: number;
  freight_inr: number;
  is_primary: boolean;
}

export interface OptimizeOutcome {
  served_kl: number;
  unmet_kl: number;
  freight_lakhs: number;
  avg_lead_days: number;
  margin_left_at_risk_lakhs: number;
  cross_region_kl?: number;
}

export interface OptimizeResponse {
  status: string;
  capacity_scale: number;
  total_need_kl: number;
  optimised: OptimizeOutcome;
  primary_only: OptimizeOutcome;
  flows: OptimizeFlow[];
  plants: { plant_id: string; name: string; capacity_kl: number; used_kl: number; utilisation_pct: number }[];
  assumptions: string[];
}
