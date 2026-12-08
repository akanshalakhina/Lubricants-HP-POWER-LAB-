import type {
  AlertResponse,
  BacktestResponse,
  ExplainResponse,
  OptimizeResponse,
  TwinResponse,
  CatalogResponse,
  CopilotStateResponse,
  ActivityEvent,
  ForecastResponse,
  ImpactResponse,
  MicroMarketResponse,
  RestockOrder,
} from './types';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getCatalog: () => fetchJson<CatalogResponse>('/api/catalog'),
  getForecast: (scenario: string, districtId?: string, skuId?: string) => {
    const params = new URLSearchParams({ scenario });
    if (districtId) params.set('district_id', districtId);
    if (skuId) params.set('sku_id', skuId);
    return fetchJson<ForecastResponse>(`/api/forecast?${params.toString()}`);
  },
  approvePreposition: (payload: {
    district_id: string;
    sku_id: string;
    transfer_kl: number;
    plant_id: string;
  }) =>
    fetchJson<{ ok: boolean }>('/api/preposition/approve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
  getMicroMarkets: (archetype = 'ALL', region = 'ALL') => {
    const params = new URLSearchParams({ archetype, region });
    return fetchJson<MicroMarketResponse>(`/api/micro-markets?${params.toString()}`);
  },
  getCopilotState: (assetId?: string, query?: string) => {
    const params = new URLSearchParams();
    if (assetId) params.set('asset_id', assetId);
    if (query) params.set('query', query);
    return fetchJson<CopilotStateResponse>(`/api/copilot/state?${params.toString()}`);
  },
  triggerRestock: (payload: {
    district_id: string;
    sku_id: string;
    qty_cases: number;
    workshop_name: string;
    mechanic_name: string;
    channel?: string;
  }) =>
    fetchJson<{ ok: boolean; order: RestockOrder; restock_orders: RestockOrder[] }>(
      '/api/copilot/restock',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    ),
  approveRestockOrder: (orderId: string) =>
    fetchJson<{ ok: boolean; order: RestockOrder; restock_orders: RestockOrder[] }>(
      `/api/copilot/restock/${orderId}/approve`,
      { method: 'POST' },
    ),
  getImpact: (p: { scenario: string; loss_pct: number; realisation_inr_per_l: number; capture_pct: number; rebalance_pct: number }) => {
    const params = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]));
    return fetchJson<ImpactResponse>(`/api/impact?${params.toString()}`);
  },
  getEvents: (limit = 20) => fetchJson<{ events: ActivityEvent[] }>(`/api/events?limit=${limit}`),
  resetDemo: () => fetchJson<{ ok: boolean }>('/api/admin/reset', { method: 'POST' }),
  getBacktest: () => fetchJson<BacktestResponse>('/api/intel/backtest'),
  getExplain: (districtId: string, skuId: string, scenario: string) =>
    fetchJson<ExplainResponse>(
      `/api/intel/explain?${new URLSearchParams({ district_id: districtId, sku_id: skuId, scenario })}`,
    ),
  getAlert: (districtId: string, skuId: string, scenario: string) =>
    fetchJson<AlertResponse>(
      `/api/intel/alert?${new URLSearchParams({ district_id: districtId, sku_id: skuId, scenario })}`,
    ),
  getTwin: (scenario: string, serviceLevel = 98) =>
    fetchJson<TwinResponse>(
      `/api/intel/twin?${new URLSearchParams({ scenario, service_level: String(serviceLevel) })}`,
    ),
  getOptimize: (scenario: string, capacityScale = 1) =>
    fetchJson<OptimizeResponse>(
      `/api/intel/optimize?${new URLSearchParams({ scenario, capacity_scale: String(capacityScale) })}`,
    ),
};
