import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FlaskConical, Route, ShieldCheck, Sigma } from 'lucide-react';
import { api } from '../api';
import type { BacktestResponse, OptimizeResponse, ScenarioDef, TwinResponse } from '../types';

interface Props {
  scenario: string;
  scenarios: ScenarioDef[];
  onScenarioChange: (scenario: string) => void;
  backtest: BacktestResponse;
  refreshKey: number;
}

const AXIS = { fontSize: 11.5, fill: '#64748b', fontFamily: 'JetBrains Mono' };
const C = { ml: '#d91e2a', reactive: '#64748b', naive: '#94a3b8', ma4: '#0ea5e9', actual: '#0b2545', ok: '#0f766e' };

function Stat({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub: string; tone?: 'ok' | 'crit' }) {
  return (
    <div className="kpi-card proof-kpi">
      <div className="kpi-label proof-kpi-label">{icon}{label}</div>
      <div className="kpi-value">{value}</div>
      <div className={`kpi-delta ${tone ?? ''}`}>{sub}</div>
    </div>
  );
}

export const ProofLab: React.FC<Props> = ({ scenario, scenarios, onScenarioChange, backtest, refreshKey }) => {
  const [serviceLevel, setServiceLevel] = useState(98);
  const [capacity, setCapacity] = useState(1);
  const [twin, setTwin] = useState<TwinResponse | null>(null);
  const [opt, setOpt] = useState<OptimizeResponse | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setBusy(true);
    api.getTwin(scenario, serviceLevel).then((t) => live && setTwin(t)).finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [scenario, serviceLevel, refreshKey]);

  useEffect(() => {
    let live = true;
    api.getOptimize(scenario, capacity).then((o) => live && setOpt(o));
    return () => {
      live = false;
    };
  }, [scenario, capacity, refreshKey]);

  const h = backtest.headline;
  const methodRows = (['ml', 'reactive', 'ma4', 'naive'] as const).map((m) => ({ key: m, name: backtest.methods[m], ...backtest.overall[m] }));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Proof Lab</h1>
          <p className="page-subtitle">
            Does it work? An honest backtest, a 6-week digital twin and a plant-routing optimiser, all on the same model
          </p>
        </div>
        <div className="header-controls">
          <select className="select-control" style={{ maxWidth: 280 }} value={scenario} onChange={(e) => onScenarioChange(e.target.value)} aria-label="Scenario">
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="kpi-grid">
        <Stat
          icon={<FlaskConical size={14} />}
          label="Forecast error, 4 weeks ahead"
          value={`${h.ml_wmape_pct}%`}
          sub={`vs ${h.reactive_wmape_pct}% for today's reorder rule (${h.error_reduction_pct}% lower)`}
          tone="ok"
        />
        <Stat
          icon={<ShieldCheck size={14} />}
          label="Plans that leave the shelf short"
          value={`${h.ml_short_shelf_pct}%`}
          sub={`vs ${h.reactive_short_shelf_pct}% with reactive ordering`}
          tone="ok"
        />
        <Stat
          icon={<Sigma size={14} />}
          label="Counter sales lost, next 6 weeks"
          value={twin ? `−${twin.delta.lost_sales_reduction_pct}%` : '…'}
          sub={twin ? `${twin.delta.lost_kl_avoided.toLocaleString('en-IN')} KL kept · ₹${twin.delta.margin_saved_lakhs}L margin` : 'Running digital twin'}
          tone="ok"
        />
        <Stat
          icon={<Route size={14} />}
          label="Margin rescued by smarter routing"
          value={opt ? `₹${(opt.primary_only.margin_left_at_risk_lakhs - opt.optimised.margin_left_at_risk_lakhs).toFixed(0)}L` : '…'}
          sub={opt ? `${(opt.primary_only.unmet_kl - opt.optimised.unmet_kl).toFixed(0)} KL more served for +₹${(opt.optimised.freight_lakhs - opt.primary_only.freight_lakhs).toFixed(1)}L freight` : 'Solving LP'}
          tone="ok"
        />
      </div>

      {/* 1. Backtest */}
      <div className="split-12" style={{ marginBottom: 20 }}>
        <div className="card col-7">
          <div className="card-header">
            <div>
              <h2 className="card-title">1 · Backtest: what each method would have predicted</h2>
              <p className="card-caption">Network demand, latest origin. The model only saw data up to the origin week.</p>
            </div>
            <span className="status-pill ok"><span className="status-dot" />{backtest.design.forecasts_scored.toLocaleString('en-IN')} forecasts scored</span>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={backtest.chart} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.07)" />
              <XAxis dataKey="week" tick={AXIS} tickMargin={8} />
              <YAxis tick={AXIS} width={70} domain={['auto', 'auto']} tickFormatter={(v) => `${Math.round(v)} KL`} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12.5 }} />
              <Legend verticalAlign="top" height={28} iconType="plainline" wrapperStyle={{ fontSize: 12 }} />
              <ReferenceLine x="Origin" stroke="#94a3b8" strokeDasharray="4 4" label={{ value: 'Forecast made', position: 'insideTopLeft', fontSize: 11, fill: '#475569' }} />
              <Line dataKey="actual" name="What really sold" stroke={C.actual} strokeWidth={2.6} dot={{ r: 3 }} isAnimationActive={false} />
              <Line dataKey="ml" name="LubePulse ML" stroke={C.ml} strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} />
              <Line dataKey="reactive" name="Reactive reorder rule" stroke={C.reactive} strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
              <Line dataKey="naive" name="Last week repeated" stroke={C.naive} strokeWidth={1.5} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
          <p className="proof-note">{backtest.design.method} {backtest.design.short_shelf_definition}</p>
        </div>

        <div className="card col-5">
          <div className="card-header">
            <div>
              <h2 className="card-title">Scorecard ({backtest.design.origins.length} origins × {backtest.design.pairs} pairs × {backtest.design.horizon_weeks} weeks)</h2>
              <p className="card-caption">Lower is better on every column</p>
            </div>
          </div>
          <table className="data-table proof-table">
            <thead>
              <tr>
                <th>Method</th>
                <th className="num-col">Error (WMAPE)</th>
                <th className="num-col">Bias</th>
                <th className="num-col">Short shelf</th>
              </tr>
            </thead>
            <tbody>
              {methodRows.map((r) => (
                <tr key={r.key} className={r.key === 'ml' ? 'proof-win' : ''}>
                  <td>{r.name}</td>
                  <td className="num-col">{r.wmape_pct}%</td>
                  <td className="num-col">{r.bias_pct > 0 ? '+' : ''}{r.bias_pct}%</td>
                  <td className="num-col">{r.short_shelf_rate_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3 className="proof-h3">Error by weeks ahead</h3>
          <ResponsiveContainer width="100%" height={150}>
            <BarChart data={backtest.by_horizon} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.06)" vertical={false} />
              <XAxis dataKey="horizon" tick={AXIS} />
              <YAxis tick={AXIS} tickFormatter={(v) => `${v}%`} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v: number) => `${v}%`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="ml" name="LubePulse ML" fill={C.ml} radius={[3, 3, 0, 0]} />
              <Bar dataKey="ma4" name="4-wk average" fill={C.ma4} radius={[3, 3, 0, 0]} />
              <Bar dataKey="reactive" name="Reactive rule" fill={C.reactive} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="proof-note">
            Honest read: repeating last week is almost as accurate week to week, but it under-plans growing grades.
            LubePulse has the lowest bias and leaves the shelf short half as often.
          </p>
        </div>
      </div>

      {/* 2. Digital twin */}
      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">2 · Digital twin: the same 6 weeks of demand, two ways of stocking the shelf</h2>
            <p className="card-caption">
              {twin ? `${twin.runs} Monte Carlo runs · demand error grows from ${twin.sigma_by_week_pct[0]}% to ${twin.sigma_by_week_pct[twin.sigma_by_week_pct.length - 1]}% by week 6` : 'Loading'}
              {busy && ' · updating'}
            </p>
          </div>
          <label className="proof-slider">
            <span>Safety stock service level <b className="mono">P{serviceLevel}</b></span>
            <input type="range" min={85} max={99.5} step={0.5} value={serviceLevel} onChange={(e) => setServiceLevel(Number(e.target.value))} />
          </label>
        </div>
        {twin && (
          <div className="split-12">
            <div className="col-7">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={twin.weekly} margin={{ top: 10, right: 10, left: 6, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.07)" vertical={false} />
                  <XAxis dataKey="week" tick={AXIS} />
                  <YAxis tick={AXIS} tickFormatter={(v) => `${v} KL`} width={64} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v: number) => `${v} KL`} contentStyle={{ borderRadius: 8, fontSize: 12.5 }} />
                  <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="lost_reactive" name="Lost to rivals: reactive" fill="#be123c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="lost_lubepulse" name="Lost to rivals: LubePulse" fill={C.ok} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="col-5">
              <table className="data-table proof-table">
                <thead>
                  <tr>
                    <th>6-week outcome</th>
                    <th className="num-col">Reactive</th>
                    <th className="num-col">LubePulse</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Fill rate at the counter</td>
                    <td className="num-col">{twin.policies.reactive.fill_rate_pct}%</td>
                    <td className="num-col proof-good">{twin.policies.lubepulse.fill_rate_pct}%</td>
                  </tr>
                  <tr>
                    <td>Volume lost (P10–P90)</td>
                    <td className="num-col">{twin.policies.reactive.lost_kl} KL<small>{twin.policies.reactive.lost_kl_p10}–{twin.policies.reactive.lost_kl_p90}</small></td>
                    <td className="num-col proof-good">{twin.policies.lubepulse.lost_kl} KL<small>{twin.policies.lubepulse.lost_kl_p10}–{twin.policies.lubepulse.lost_kl_p90}</small></td>
                  </tr>
                  <tr>
                    <td>Grade-weeks out of stock</td>
                    <td className="num-col">{twin.policies.reactive.stockout_pair_weeks}</td>
                    <td className="num-col proof-good">{twin.policies.lubepulse.stockout_pair_weeks}</td>
                  </tr>
                  <tr>
                    <td>Margin lost</td>
                    <td className="num-col">₹{twin.policies.reactive.lost_margin_lakhs}L</td>
                    <td className="num-col proof-good">₹{twin.policies.lubepulse.lost_margin_lakhs}L</td>
                  </tr>
                  <tr>
                    <td>Average stock held</td>
                    <td className="num-col">{twin.policies.reactive.avg_inventory_kl.toLocaleString('en-IN')} KL</td>
                    <td className="num-col proof-good">{twin.policies.lubepulse.avg_inventory_kl.toLocaleString('en-IN')} KL</td>
                  </tr>
                </tbody>
              </table>
              <div className="proof-callout">
                <b>{twin.delta.lost_sales_reduction_pct}% fewer lost sales</b> with <b>{Math.abs(twin.delta.inventory_change_pct)}% {twin.delta.inventory_change_pct <= 0 ? 'less' : 'more'} stock</b>.
                Most of the stock saving comes from no longer refilling slow legacy grades.
              </div>
            </div>
          </div>
        )}
        {twin && (
          <ul className="proof-assumptions">
            {twin.assumptions.map((a) => <li key={a}>{a}</li>)}
          </ul>
        )}
      </div>

      {/* 3. Optimiser + drivers */}
      <div className="split-12" style={{ marginBottom: 20 }}>
        <div className="card col-7">
          <div className="card-header">
            <div>
              <h2 className="card-title">3 · Plant routing optimiser (linear programme)</h2>
              <p className="card-caption">Which plant ships what, when spare capacity is limited</p>
            </div>
            <label className="proof-slider">
              <span>Plant spare capacity <b className="mono">×{capacity.toFixed(1)}</b></span>
              <input type="range" min={0.5} max={2} step={0.1} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} />
            </label>
          </div>
          {opt && (
            <>
              <div className="proof-compare">
                <div>
                  <span>Primary plant only (today)</span>
                  <b>{opt.primary_only.unmet_kl} KL unserved</b>
                  <small>₹{opt.primary_only.margin_left_at_risk_lakhs}L margin left at risk · freight ₹{opt.primary_only.freight_lakhs}L</small>
                </div>
                <div className="win">
                  <span>LubePulse optimiser</span>
                  <b>{opt.optimised.unmet_kl} KL unserved</b>
                  <small>₹{opt.optimised.margin_left_at_risk_lakhs}L at risk · freight ₹{opt.optimised.freight_lakhs}L · {opt.optimised.cross_region_kl} KL re-routed</small>
                </div>
              </div>
              <ResponsiveContainer width="100%" height={170}>
                <BarChart data={opt.plants} layout="vertical" margin={{ top: 4, right: 30, left: 10, bottom: 0 }}>
                  <XAxis type="number" tick={AXIS} tickFormatter={(v) => `${v} KL`} />
                  <YAxis type="category" dataKey="plant_id" tick={AXIS} width={100} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="capacity_kl" name="Spare capacity" fill="#e2e8f0" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="used_kl" name="Allocated" radius={[0, 4, 4, 0]}>
                    {opt.plants.map((p) => <Cell key={p.plant_id} fill={p.utilisation_pct >= 99 ? '#d91e2a' : '#0b2545'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="table-wrap" style={{ maxHeight: 210, overflow: 'auto' }}>
                <table className="data-table proof-table">
                  <thead>
                    <tr>
                      <th>Plant → cluster</th>
                      <th className="num-col">KL</th>
                      <th className="num-col">Road km</th>
                      <th className="num-col">Lead</th>
                      <th>Route</th>
                    </tr>
                  </thead>
                  <tbody>
                    {opt.flows.map((f) => (
                      <tr key={`${f.plant_id}-${f.district_id}`}>
                        <td>{f.plant_id} → {f.district_name}</td>
                        <td className="num-col">{f.kl}</td>
                        <td className="num-col">{f.km.toLocaleString('en-IN')}</td>
                        <td className="num-col">{f.lead_days} d</td>
                        <td>{f.is_primary ? <span className="status-pill ok">Primary</span> : <span className="status-pill info">Re-routed</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="card col-5">
          <div className="card-header">
            <div>
              <h2 className="card-title">What the model listens to</h2>
              <p className="card-caption">Permutation importance on the 4-week holdout</p>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={backtest.global_drivers} layout="vertical" margin={{ top: 0, right: 30, left: 10, bottom: 0 }}>
              <XAxis type="number" tick={AXIS} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
              <YAxis type="category" dataKey="driver" tick={{ ...AXIS, fontFamily: 'inherit' }} width={170} />
              <Tooltip formatter={(v: number) => `${v}%`} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
              <Bar dataKey="share_pct" fill="#0b2545" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
          <p className="proof-note">
            On simulated data the model leans on recent sell-out momentum. VAHAN, freight and season inputs matter at turning points
            and for new grades with little history. The pilot re-tests this on real HPCL secondary sales.
          </p>
          <h3 className="proof-h3">By product tier</h3>
          <table className="data-table proof-table">
            <thead>
              <tr>
                <th>Tier</th>
                <th className="num-col">ML error</th>
                <th className="num-col">Reactive error</th>
                <th className="num-col">Short shelf (ML / reactive)</th>
              </tr>
            </thead>
            <tbody>
              {backtest.by_tier.map((t) => (
                <tr key={t.tier}>
                  <td>{t.tier}</td>
                  <td className="num-col">{t.ml_wmape_pct}%</td>
                  <td className="num-col">{t.reactive_wmape_pct}%</td>
                  <td className="num-col">{t.ml_short_pct}% / {t.reactive_short_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {opt && (
        <ul className="proof-assumptions">
          {opt.assumptions.map((a) => <li key={a}>{a}</li>)}
          <li>All district, SKU and inventory data is simulated for the prototype; the pilot swaps in HPCL secondary sales.</li>
        </ul>
      )}
    </div>
  );
};
