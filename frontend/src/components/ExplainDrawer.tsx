import React, { useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, MessageCircle, X } from 'lucide-react';
import { api } from '../api';
import type { AlertResponse, ForecastRecord } from '../types';

interface Props {
  record: ForecastRecord;
  scenario: string;
  approved: boolean;
  onApprove: (rec: ForecastRecord) => Promise<void>;
  onClose: () => void;
}

export const ExplainDrawer: React.FC<Props> = ({ record, scenario, approved, onApprove, onClose }) => {
  const [data, setData] = useState<AlertResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setData(null);
    api
      .getAlert(record.district_id, record.sku_id, scenario)
      .then((d) => live && setData(d))
      .catch((e) => live && setError(String(e)));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      live = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [record.district_id, record.sku_id, scenario, onClose]);

  const ex = data?.explanation;
  const maxEffect = ex ? Math.max(0.01, ...ex.contributions.map((c) => Math.abs(c.effect_kl))) : 1;
  const bandData = ex?.band.map((b) => ({ ...b, range: [b.p10, b.p90] as [number, number] }));

  return (
    <div className="xd-backdrop" onClick={onClose}>
      <aside className="xd-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Why this alert">
        <header className="xd-head">
          <div>
            <div className="xd-eyebrow">Why is LubePulse flagging this?</div>
            <h2>{record.sku_name}</h2>
            <div className="xd-sub">{record.district_name} · {record.distributor_name}</div>
          </div>
          <button className="xd-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>

        {error && <p style={{ color: '#be123c' }}>{error}</p>}
        {!ex && !error && <p className="xd-sub">Reading the model…</p>}

        {ex && (
          <>
            <p className="xd-narrative">{ex.narrative}</p>

            <div className="xd-kpis">
              <div>
                <span>Next week, LubePulse</span>
                <b>{ex.w1_forecast_kl} KL</b>
              </div>
              <div>
                <span>Reorder rule plans</span>
                <b>{ex.reactive_plan_kl} KL</b>
                <small className="crit">{ex.gap_vs_reactive_pct > 0 ? '+' : ''}{ex.gap_vs_reactive_pct}% gap</small>
              </div>
              <div>
                <span>Shelf cover</span>
                <b>{ex.days_of_cover} d</b>
                <small>{ex.lead_days}-day lead time</small>
              </div>
            </div>

            <h3 className="xd-h3">Forecast range, next 6 weeks (P10–P90)</h3>
            <ResponsiveContainer width="100%" height={170}>
              <ComposedChart data={bandData} margin={{ top: 6, right: 8, left: -6, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(15,23,42,0.07)" />
                <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={44} domain={['auto', 'auto']} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Area dataKey="range" name="P10–P90" stroke="none" fill="rgba(217,30,42,0.14)" isAnimationActive={false} />
                <Line dataKey="p50" name="Forecast" stroke="#d91e2a" strokeWidth={2.4} dot={{ r: 3 }} isAnimationActive={false} />
                <ReferenceLine y={ex.reactive_plan_kl} stroke="#64748b" strokeDasharray="5 4" label={{ value: 'Reorder rule', position: 'insideBottomRight', fontSize: 10.5, fill: '#475569' }} />
              </ComposedChart>
            </ResponsiveContainer>

            <h3 className="xd-h3">What moved this forecast (vs a typical cluster for this grade)</h3>
            <div className="xd-drivers">
              {ex.contributions.map((c) => (
                <div key={c.driver} className="xd-driver">
                  <span>{c.driver}</span>
                  <div className="xd-track">
                    <i
                      className={c.effect_kl >= 0 ? 'up' : 'down'}
                      style={{ width: `${(Math.abs(c.effect_kl) / maxEffect) * 50}%`, [c.effect_kl >= 0 ? 'left' : 'right']: '50%' } as React.CSSProperties}
                    />
                  </div>
                  <b className="mono">{c.effect_kl > 0 ? '+' : ''}{c.effect_kl} KL</b>
                </div>
              ))}
            </div>
            <p className="xd-note">{ex.method_note}</p>

            <h3 className="xd-h3"><MessageCircle size={14} /> What the distributor receives on WhatsApp</h3>
            <div className="xd-wa">
              <div className="xd-wa-to">To: {data!.to}</div>
              <div className="xd-wa-bubble">
                {data!.message.split('\n').map((line, i) => (
                  <div key={i}>{line.replace(/\*/g, '')}</div>
                ))}
                <span className="xd-wa-time">now ✓✓</span>
              </div>
            </div>

            <div className="xd-actions">
              {approved ? (
                <span className="status-pill ok"><CheckCircle2 size={14} /> Transfer already scheduled</span>
              ) : record.preposition_kl > 0 ? (
                <button
                  className="btn-accent"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onApprove(record);
                      onClose();
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Approve {record.preposition_kl} KL from {record.plant_id}
                </button>
              ) : null}
              <button className="btn-secondary" onClick={onClose}>Close</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
