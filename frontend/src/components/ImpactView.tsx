import React, { useEffect, useState } from 'react';
import { ArrowRight, Box, Repeat, RotateCcw, Truck, Wrench } from 'lucide-react';
import { api } from '../api';
import type { ActivityEvent, ImpactResponse, TwinResponse } from '../types';

interface Props {
  scenario: string;
  scenarios: { id: string; label: string }[];
  refreshKey: number;
  onReset: () => Promise<void>;
}

const STORY = [
  { icon: Wrench, title: 'Vehicle comes in', text: 'Routine oil change at an independent workshop', tone: 'navy' },
  { icon: Box, title: 'HP grade is out', text: 'Premium BS-VI / EV grade not on the shelf', tone: 'crit' },
  { icon: Repeat, title: 'Rival oil poured', text: 'Mechanic picks what is available; habit forms', tone: 'crit' },
  { icon: Truck, title: 'HPCL sees it weeks later', text: 'Only as a dip in secondary sales', tone: 'navy' },
];

function Slider(props: {
  label: string; value: number; min: number; max: number; step: number; suffix?: string; prefix?: string;
  onChange: (v: number) => void;
}) {
  const { label, value, min, max, step, suffix = '', prefix = '', onChange } = props;
  return (
    <label className="impact-slider">
      <span className="impact-slider-row">
        <span>{label}</span>
        <span className="mono impact-slider-val">{prefix}{value}{suffix}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export function ImpactView({ scenario, scenarios, refreshKey, onReset }: Props) {
  const [lossPct, setLossPct] = useState(1);
  const [realisation, setRealisation] = useState(250);
  const [capture, setCapture] = useState(40);
  const [rebalance, setRebalance] = useState(20);
  const [sc, setSc] = useState(scenario);
  const [impact, setImpact] = useState<ImpactResponse | null>(null);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [resetting, setResetting] = useState(false);
  const [twin, setTwin] = useState<TwinResponse | null>(null);

  useEffect(() => {
    api.getTwin(sc).then(setTwin).catch(() => setTwin(null));
  }, [sc, refreshKey]);

  useEffect(() => {
    const t = setTimeout(async () => {
      setImpact(
        await api.getImpact({ scenario: sc, loss_pct: lossPct, realisation_inr_per_l: realisation, capture_pct: capture, rebalance_pct: rebalance }),
      );
    }, 120);
    return () => clearTimeout(t);
  }, [sc, lossPct, realisation, capture, rebalance, refreshKey]);

  useEffect(() => {
    api.getEvents(12).then((r) => setEvents(r.events));
  }, [refreshKey]);

  const handleReset = async () => {
    setResetting(true);
    await onReset();
    setEvents([]);
    setResetting(false);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Business Case &amp; Pilot Impact</h1>
          <p className="page-subtitle">Why the problem matters to HPCL, and what a one-cluster pilot is expected to deliver</p>
        </div>
        <div className="header-controls">
          <select className="input-control" value={sc} onChange={(e) => setSc(e.target.value)}>
            {scenarios.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      <section className="card impact-story">
        <div className="card-header"><div className="card-title">The moment of loss</div></div>
        <div className="impact-story-row">
          {STORY.map((s, i) => (
            <React.Fragment key={s.title}>
              <div className="impact-story-step">
                <div className={`impact-story-icon ${s.tone}`}><s.icon size={20} strokeWidth={1.8} /></div>
                <div className="impact-story-title">{s.title}</div>
                <div className="impact-story-text">{s.text}</div>
              </div>
              {i < STORY.length - 1 && <ArrowRight className="impact-story-arrow" size={18} />}
            </React.Fragment>
          ))}
        </div>
      </section>

      <div className="impact-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <div className="card-title">National revenue at stake</div>
              <div className="card-caption">HPCL FY26 lubricant volume × share lost at the counter</div>
            </div>
          </div>
          <div className="impact-hero crit">
            <div className="impact-hero-num tnum">₹{impact ? impact.national.revenue_at_stake_cr.toFixed(0) : '—'} Cr</div>
            <div className="impact-hero-sub">
              per year if {lossPct}% of volume ({impact?.national.lost_million_litres ?? '—'} M litres) is lost to stockouts
            </div>
          </div>
          <Slider label="Volume lost at the counter" value={lossPct} min={0.5} max={5} step={0.5} suffix="%" onChange={setLossPct} />
          <Slider label="Average realisation per litre" value={realisation} min={150} max={400} step={10} prefix="₹" onChange={setRealisation} />
          <ul className="impact-assumptions">
            {impact?.national.assumptions.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Pilot outcome: next 6 weeks, 16 clusters</div>
              <div className="card-caption">Modelled on the live demand forecast</div>
            </div>
          </div>
          <div className="impact-kpis">
            <div className="impact-kpi ok">
              <div className="kpi-label">Margin protected</div>
              <div className="impact-kpi-num tnum">₹{impact?.pilot.outcome.margin_protected_lakhs ?? '—'}L</div>
              <div className="kpi-delta">of ₹{impact?.pilot.network.margin_exposed_lakhs ?? '—'}L exposed</div>
            </div>
            <div className="impact-kpi info">
              <div className="kpi-label">Distributor cash freed</div>
              <div className="impact-kpi-num tnum">₹{impact?.pilot.outcome.cash_freed_lakhs ?? '—'}L</div>
              <div className="kpi-delta">of ₹{impact?.pilot.network.trapped_capital_lakhs ?? '—'}L trapped</div>
            </div>
            <div className="impact-kpi crit">
              <div className="kpi-label">Stockouts avoided</div>
              <div className="impact-kpi-num tnum">{impact?.pilot.outcome.stockouts_avoided ?? '—'}</div>
              <div className="kpi-delta">of {impact?.pilot.network.critical_pairs ?? '—'} critical SKU-clusters</div>
            </div>
          </div>
          <Slider label="Stockouts captured by early sensing" value={capture} min={10} max={80} step={5} suffix="%" onChange={setCapture} />
          <Slider label="Slow stock rebalanced between distributors" value={rebalance} min={5} max={60} step={5} suffix="%" onChange={setRebalance} />
          {twin && (
            <div className="impact-twin">
              <b>Digital twin cross-check</b> (Proof Lab, {twin.runs} runs, P{twin.service_level_pct} safety stock):
              lost counter sales fall <b>{twin.delta.lost_sales_reduction_pct}%</b>, keeping{' '}
              <b>₹{twin.delta.margin_saved_lakhs}L</b> of margin in 6 weeks with{' '}
              <b>{Math.abs(twin.delta.inventory_change_pct)}% less stock</b>. The sliders above are the more conservative view.
            </div>
          )}
          <p className="impact-note">{impact?.pilot.note}</p>
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Live activity log</div>
            <div className="card-caption">Every workshop restock, distributor approval and plant transfer made in this demo</div>
          </div>
          <button className="btn-secondary" onClick={handleReset} disabled={resetting}>
            <RotateCcw size={14} /> {resetting ? 'Resetting…' : 'Reset demo data'}
          </button>
        </div>
        {events.length === 0 ? (
          <p className="impact-empty">No actions yet. Trigger a 1-tap restock in Workshop Copilot or approve a transfer in Demand Tower.</p>
        ) : (
          <ul className="impact-feed">
            {events.map((e) => (
              <li key={e.id}>
                <span className={`impact-feed-kind ${e.kind}`}>{e.kind}</span>
                <span className="impact-feed-msg">{e.message}</span>
                <span className="impact-feed-time mono">{new Date(e.created_ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
