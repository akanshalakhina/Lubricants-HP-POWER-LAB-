import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, HelpCircle, RefreshCw } from 'lucide-react';
import type {
  BlendingPlant,
  ForecastRecord,
  ForecastResponse,
  LubeSKU,
  OptimizeResponse,
  ScenarioDef,
  TwinResponse,
} from '../types';
import type { TwinCue } from './Network3D';

const Network3D = lazy(() => import('./Network3D'));

interface CommandTowerProps {
  data: ForecastResponse;
  plants: BlendingPlant[];
  skus: LubeSKU[];
  scenarios: ScenarioDef[];
  scenario: string;
  selectedDistrictId: string;
  onScenarioChange: (scenario: string) => void;
  onSelectDistrict: (districtId: string) => void;
  onApprovePreposition: (rec: ForecastRecord) => Promise<void>;
  onExplain: (rec: ForecastRecord) => void;
  loading: boolean;
  twin: TwinResponse | null;
  optimize: OptimizeResponse | null;
  cue: TwinCue | null;
}

function formatLakhs(inr: number): string {
  return `₹${(inr / 100000).toFixed(2)}L`;
}

export const CommandTower: React.FC<CommandTowerProps> = ({
  data,
  plants,
  skus,
  scenarios,
  scenario,
  selectedDistrictId,
  onScenarioChange,
  onSelectDistrict,
  onApprovePreposition,
  onExplain,
  loading,
  twin,
  optimize,
  cue,
}) => {
  const [selectedSkuId, setSelectedSkuId] = useState<string>('ALL');
  const [approvingKey, setApprovingKey] = useState<string | null>(null);
  const [showAllAlerts, setShowAllAlerts] = useState(false);

  const filteredRecords = useMemo(() => {
    return data.all_records.filter((r) => {
      if (selectedDistrictId && r.district_id !== selectedDistrictId) return false;
      if (selectedSkuId !== 'ALL' && r.sku_id !== selectedSkuId) return false;
      return true;
    });
  }, [data.all_records, selectedDistrictId, selectedSkuId]);

  const priorityQueue = useMemo(() => {
    return data.priority_prepositions.filter((r) => {
      if (selectedDistrictId && r.district_id !== selectedDistrictId) return false;
      if (selectedSkuId !== 'ALL' && r.sku_id !== selectedSkuId) return false;
      return true;
    });
  }, [data.priority_prepositions, selectedDistrictId, selectedSkuId]);

  // Build 8-week history + 6-week ML forecast vs lagged reactive ordering curve
  const trajectorySeries = useMemo(() => {
    const src = filteredRecords.length > 0 ? filteredRecords : data.all_records;
    const histLen = src[0]?.history_tail_kl.length ?? 8;
    const fcLen = src[0]?.forecast_weekly_kl.length ?? 6;
    const points: {
      week: string;
      actualKl?: number;
      mlForecastKl?: number;
      reactiveRuleKl?: number;
      protectedGapKl?: number;
    }[] = [];

    for (let i = 0; i < histLen; i++) {
      const sumHist = src.reduce((acc, r) => acc + (r.history_tail_kl[i] ?? 0), 0);
      points.push({
        week: `W-${histLen - 1 - i}`,
        actualKl: Number(sumHist.toFixed(1)),
      });
    }

    const reactiveTotal = src.reduce((acc, r) => acc + r.reactive_baseline_weekly_kl, 0);
    // Bridge last actual point into W+1 cleanly
    const lastHistSum = points[points.length - 1]?.actualKl ?? 0;
    points[points.length - 1] = {
      ...points[points.length - 1],
      mlForecastKl: lastHistSum,
      reactiveRuleKl: lastHistSum,
    };

    for (let h = 0; h < fcLen; h++) {
      const mlSum = src.reduce((acc, r) => acc + (r.forecast_weekly_kl[h] ?? 0), 0);
      points.push({
        week: `W+${h + 1}`,
        mlForecastKl: Number(mlSum.toFixed(1)),
        reactiveRuleKl: Number(reactiveTotal.toFixed(1)),
        protectedGapKl: Number(Math.max(0, mlSum - reactiveTotal).toFixed(1)),
      });
    }
    return points;
  }, [filteredRecords, data.all_records]);

  const approvedSet = useMemo(() => {
    return new Set(data.approved_transfers.map((t) => `${t.district_id}::${t.sku_id}`));
  }, [data.approved_transfers]);

  const handleApprove = async (rec: ForecastRecord) => {
    const key = `${rec.district_id}::${rec.sku_id}`;
    setApprovingKey(key);
    try {
      await onApprovePreposition(rec);
    } finally {
      setApprovingKey(null);
    }
  };

  return (
    <div>
      {/* Page Header & Scenario Switcher */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Demand Sensing & Pre-Positioning Tower</h1>
          <p className="page-subtitle">
            6-week demand forecast for 16 industrial &amp; highway clusters × 10 HP grades, with the stock to move now
          </p>
        </div>
        <div className="header-controls" style={{ flexWrap: 'nowrap' }}>
          <select
            id="scenario-select"
            name="scenario"
            className="select-control"
            style={{ maxWidth: 260 }}
            value={scenario}
            onChange={(e) => onScenarioChange(e.target.value)}
            aria-label="Market scenario simulation"
          >
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <select
            id="sku-filter-select"
            name="sku_filter"
            className="select-control"
            style={{ maxWidth: 210 }}
            value={selectedSkuId}
            onChange={(e) => setSelectedSkuId(e.target.value)}
            aria-label="Filter by SKU"
          >
            <option value="ALL">All 10 HPCL SKUs</option>
            {skus.map((s) => (
              <option key={s.sku_id} value={s.sku_id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            id="district-filter-select"
            className="select-control"
            style={{ maxWidth: 200 }}
            value={selectedDistrictId}
            onChange={(e) => onSelectDistrict(e.target.value)}
            aria-label="Filter by cluster"
          >
            <option value="">All 16 clusters</option>
            {data.district_summaries.map((d) => (
              <option key={d.district_id} value={d.district_id}>
                {d.name.split(' (')[0]}
              </option>
            ))}
          </select>
          {loading && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#64748b', fontSize: 12.5 }}>
              <RefreshCw size={14} /> Updating
            </span>
          )}
        </div>
      </div>

      {/* Top 4 KPI Cards (clean numbers only) */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">6-week projected volume</div>
          <div className="kpi-value">{data.kpis.total_6w_forecast_kl.toLocaleString('en-IN')} KL</div>
          <div className="kpi-delta">{data.scenario.label}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">SKUs needing pre-positioning</div>
          <div className="kpi-value">{data.kpis.at_risk_skus_count}</div>
          <div className="kpi-delta crit">
            {data.kpis.critical_skus_count} critical (&lt;10.5 days cover)
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Margin protected vs reactive ordering</div>
          <div className="kpi-value">₹{data.kpis.protected_margin_lakhs.toFixed(1)}L</div>
          <div className="kpi-delta ok">
            Via {data.kpis.recommended_preposition_kl} KL proactive dispatch
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Trapped capital in slow SKUs</div>
          <div className="kpi-value">₹{data.kpis.trapped_capital_lakhs.toFixed(1)}L</div>
          <div className="kpi-delta">Overstock &gt;52 days cover (legacy grades)</div>
        </div>
      </div>

      {/* Hero: interactive 3D demand network */}
      <div className="card n3d-card">
        <Suspense fallback={<div className="n3d-wrap" />}>
          <Network3D
            districts={data.district_summaries}
            plants={plants}
            selectedDistrictId={selectedDistrictId}
            onSelectDistrict={onSelectDistrict}
            twin={twin}
            optimize={optimize}
            cue={cue}
          />
        </Suspense>
      </div>

      {/* Forecast vs reactive ordering (full width) */}
      <div style={{ marginBottom: '20px' }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">
                LubePulse ML Forecast vs Lagged Reactive Ordering
              </h2>
              <p className="card-caption">
                {selectedDistrictId ? `${selectedDistrictId} cluster` : 'Pan-network'} ·{' '}
                {selectedSkuId === 'ALL' ? 'All SKUs combined' : selectedSkuId} (Kiloliters / week)
              </p>
            </div>
            <span className="status-pill crit">
              <span className="status-dot" />
              Avoided stockout gap
            </span>
          </div>

          <div style={{ flex: 1, minHeight: 340 }}>
            <ResponsiveContainer width="100%" height={350}>
              <ComposedChart data={trajectorySeries} margin={{ top: 18, right: 18, left: 10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(15, 23, 42, 0.07)" />
                <XAxis
                  dataKey="week"
                  tickMargin={8}
                  tick={{ fontSize: 11.5, fill: '#64748b', fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: 'rgba(15, 23, 42, 0.12)' }}
                />
                <YAxis
                  width={68}
                  domain={[(min: number) => Math.max(0, Math.floor((min * 0.85) / 100) * 100), 'auto']}
                  tickMargin={6}
                  tick={{ fontSize: 11.5, fill: '#64748b', fontFamily: 'JetBrains Mono' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v} KL`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid rgba(15,23,42,0.12)',
                    fontSize: 12.5,
                  }}
                />
                <Legend
                  verticalAlign="top"
                  height={28}
                  iconType="plainline"
                  wrapperStyle={{ fontSize: 12, color: '#475569' }}
                />
                <ReferenceLine x="W-0" stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'Today', position: 'insideTopRight', fontSize: 11, fill: '#475569' }} />
                <Area
                  type="monotone"
                  dataKey="mlForecastKl"
                  name="LubePulse ML Forecast (KL)"
                  stroke="#d91e2a"
                  strokeWidth={2.4}
                  fill="rgba(217, 30, 42, 0.09)"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actualKl"
                  name="Historical Actuals (KL)"
                  stroke="#0b2545"
                  strokeWidth={2.4}
                  dot={{ r: 3, fill: '#0b2545' }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="reactiveRuleKl"
                  name="Reactive Trailing Order (KL)"
                  stroke="#64748b"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div
            style={{
              marginTop: '12px',
              padding: '12px 14px',
              backgroundColor: '#f8fafc',
              borderRadius: '8px',
              border: '1px solid rgba(15, 23, 42, 0.06)',
              fontSize: '12.5px',
              color: '#475569',
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <span>
              <strong>Driver insight:</strong> {data.scenario.summary}
            </span>

          </div>
        </div>
      </div>

      {/* Pre-Positioning Action Table */}
      <div className="card" style={{ marginBottom: '20px' }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">Priority Stock Pre-Positioning Queue (W+1 to W+4)</h2>
            <p className="card-caption">
              High-margin SKUs projected to hit stockout under reactive ordering; dispatch from blending hub ahead of demand
            </p>
          </div>
          {priorityQueue.length > 8 && (
            <button className="btn-secondary" onClick={() => setShowAllAlerts((v) => !v)}>
              {showAllAlerts ? 'Show top 8' : `Show all ${priorityQueue.length} alerts`}
            </button>
          )}
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Cluster & Distributor</th>
                <th>SKU & Segment Tier</th>
                <th>Feed Plant</th>
                <th className="num-col">On-Hand Cover</th>
                <th className="num-col">6W Forecast</th>
                <th className="num-col">Pre-Position</th>
                <th className="num-col">Margin at Risk</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {priorityQueue.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '24px 12px', color: '#64748b' }}>
                    All monitored SKUs in this filter currently maintain healthy inventory cover (&gt;16.5 days).
                  </td>
                </tr>
              ) : (
                priorityQueue.slice(0, showAllAlerts ? priorityQueue.length : 8).map((r) => {
                const key = `${r.district_id}::${r.sku_id}`;
                const isApproved = approvedSet.has(key);
                return (
                  <tr key={key}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{r.district_name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{r.distributor_name}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{r.sku_name}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {r.tier} · {r.margin_pct}% margin
                        {r.live_copilot_boost_kl > 0 && (
                          <span style={{ color: '#d91e2a', marginLeft: 6 }}>
                            (+{r.live_copilot_boost_kl} KL copilot trigger)
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="mono" style={{ fontSize: 12 }}>{r.plant_id}</span>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.lead_days}d lead</div>
                    </td>
                    <td className="num-col">
                      <div>{r.days_of_cover} d</div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{r.on_hand_kl} KL</div>
                    </td>
                    <td className="num-col">{r.forecast_6w_kl} KL</td>
                    <td className="num-col" style={{ fontWeight: 600, color: '#0b2545' }}>
                      +{r.preposition_kl} KL
                    </td>
                    <td className="num-col" style={{ color: '#be123c', fontWeight: 600 }}>
                      {formatLakhs(r.at_risk_margin_inr)}
                    </td>
                    <td>
                      {r.status === 'CRITICAL_STOCKOUT' ? (
                        <span className="status-pill crit">
                          <span className="status-dot" />
                          Critical ({r.stockout_prob_pct}%)
                        </span>
                      ) : (
                        <span className="status-pill warn">
                          <span className="status-dot" />
                          Pre-position
                        </span>
                      )}
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button className="btn-secondary why-btn" onClick={() => onExplain(r)} title="Why is this flagged?">
                        <HelpCircle size={13} /> Why?
                      </button>{' '}
                      {isApproved ? (
                        <span className="status-pill ok">
                          <CheckCircle2 size={13} />
                          Dispatched
                        </span>
                      ) : (
                        <button
                          className="btn-secondary"
                          disabled={approvingKey === key}
                          onClick={() => handleApprove(r)}
                        >
                          Approve <ArrowRight size={13} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Row: Working Capital Rebalance + Scheduled Transfers (shown once something is approved) */}
      <div className="split-12">
        <div className={`card ${data.approved_transfers.length ? 'col-7' : 'col-12'}`}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Trapped Working Capital Rebalance</h2>
              <p className="card-caption">
                Slow-moving legacy SKUs (&gt;52 days cover) flagged for inter-distributor swap instead of fresh POs
              </p>
            </div>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>District</th>
                  <th>Slow-Moving SKU</th>
                  <th className="num-col">Cover</th>
                  <th className="num-col">Excess</th>
                  <th className="num-col">Locked Capital</th>
                </tr>
              </thead>
              <tbody>
                {data.overstock_rebalances.slice(0, 5).map((r) => (
                  <tr key={`over-${r.district_id}-${r.sku_id}`}>
                    <td>{r.district_name}</td>
                    <td>{r.sku_name}</td>
                    <td className="num-col">{r.days_of_cover} d</td>
                    <td className="num-col">{r.overstock_kl} KL</td>
                    <td className="num-col" style={{ fontWeight: 600 }}>
                      {formatLakhs(r.overstock_capital_inr)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {data.approved_transfers.length > 0 && (
        <div className="card col-5">
          <div className="card-header">
            <div>
              <h2 className="card-title">Scheduled Plant Transfers</h2>
              <p className="card-caption">Approved pre-positioning dispatches in current session</p>
            </div>
          </div>
          {data.approved_transfers.length === 0 ? (
            <div style={{ padding: '24px 0', color: '#64748b', fontSize: 13 }}>
              No transfers approved yet. Click Approve on any stockout alert above to queue a plant dispatch.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.approved_transfers.slice(0, 6).map((t) => (
                <div
                  key={t.transfer_id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    backgroundColor: '#f8fafc',
                    border: '1px solid rgba(15,23,42,0.08)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 12.5,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {t.plant_id} → {t.district_name}
                    </div>
                    <div style={{ color: '#64748b' }}>
                      {t.sku_name} · <span className="mono">{t.transfer_id}</span>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="mono" style={{ fontWeight: 600, color: '#0f766e' }}>
                      +{t.transfer_kl} KL
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>{t.created_at}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};
