import React, { useState } from 'react';
import { CheckCircle2, MapPin, Send } from 'lucide-react';
import type { MicroMarketPincode, MicroMarketResponse } from '../types';

interface MicroMarketViewProps {
  data: MicroMarketResponse;
  archetype: string;
  region: string;
  onFilterChange: (archetype: string, region: string) => void;
  onPushStarterBundle: (pincode: MicroMarketPincode) => Promise<void>;
}

export const MicroMarketView: React.FC<MicroMarketViewProps> = ({
  data,
  archetype,
  region,
  onFilterChange,
  onPushStarterBundle,
}) => {
  const [showAllPins, setShowAllPins] = useState(false);
  const [pushedPincodes, setPushedPincodes] = useState<Set<string>>(new Set());
  const [busyPin, setBusyPin] = useState<string | null>(null);

  const handlePush = async (p: MicroMarketPincode) => {
    setBusyPin(p.pincode);
    try {
      await onPushStarterBundle(p);
      setPushedPincodes((prev) => new Set(prev).add(p.pincode));
    } finally {
      setBusyPin(null);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Hidden Micro-Market Discovery</h1>
          <p className="page-subtitle">
            Pincode-level white-space scoring fusing VAHAN vehicle mix, workshop density, EV hubs &amp; data center clusters
          </p>
        </div>
        <div className="header-controls" style={{ flexWrap: 'nowrap' }}>
          <select
            id="mm-archetype-select"
            name="mm_archetype"
            className="select-control"
            value={archetype}
            onChange={(e) => onFilterChange(e.target.value, region)}
            aria-label="Filter micro-market archetype"
          >
            <option value="ALL">All micro-market types</option>
            {data.archetypes.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            id="mm-region-select"
            name="mm_region"
            className="select-control"
            value={region}
            onChange={(e) => onFilterChange(archetype, e.target.value)}
            aria-label="Filter region"
          >
            <option value="ALL">All HPCL regions</option>
            <option value="West">West</option>
            <option value="South">South</option>
            <option value="North">North</option>
            <option value="East">East</option>
          </select>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Untapped high-potential pincodes</div>
          <div className="kpi-value">{data.summary.untapped_pincodes_count}</div>
          <div className="kpi-delta">Ranked by spatial opportunity index</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Unmapped independent workshops</div>
          <div className="kpi-value">{data.summary.unmapped_workshops_count.toLocaleString('en-IN')}</div>
          <div className="kpi-delta">Direct mechanic onboarding pool</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Current HPCL penetration</div>
          <div className="kpi-value">{data.summary.avg_hpcl_coverage_pct}%</div>
          <div className="kpi-delta crit">vs 50–62% competitor stronghold</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Projected monthly margin uplift</div>
          <div className="kpi-value">₹{data.summary.projected_monthly_margin_lakhs.toFixed(1)}L</div>
          <div className="kpi-delta ok">High-margin synthetic, EV &amp; thermal mix</div>
        </div>
      </div>

      {/* Compact 6-Column Table — fits cleanly inside 1280px desktop without horizontal clipping */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Ranked Pincode Expansion Ledger</h2>
            <p className="card-caption">
              Deploy curated 3-SKU starter bundles to the nearest HPCL distributor before competitors lock in mechanics
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Pincode &amp; Hidden Growth Signal</th>
                <th>Segment</th>
                <th className="num-col">Score &amp; Share</th>
                <th className="num-col">Fleet / EV / DC</th>
                <th>Starter Bundle &amp; Margin</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.pincodes.slice(0, showAllPins ? data.pincodes.length : 6).map((p) => {
                const pushed = pushedPincodes.has(p.pincode);
                return (
                  <tr key={p.pincode}>
                    <td style={{ maxWidth: 320 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <MapPin size={14} color="#64748b" style={{ flexShrink: 0 }} />
                        <span className="mono">{p.pincode}</span>
                        <span>· {p.locality}</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                        {p.district_name} · {p.independent_workshops} workshops · {p.nearest_distributor_km} km to{' '}
                        {p.distributor_name}
                      </div>
                      <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>{p.why_hidden_signal}</div>
                    </td>
                    <td>
                      <span
                        className={`status-pill ${
                          p.archetype.includes('EV') || p.archetype.includes('Data Center')
                            ? 'info'
                            : 'warn'
                        }`}
                      >
                        <span className="status-dot" />
                        {p.archetype}
                      </span>
                    </td>
                    <td className="num-col">
                      <div style={{ fontWeight: 600, color: '#0b2545' }}>{p.opportunity_score} / 100</div>
                      <div style={{ fontSize: 11.5, color: '#be123c' }}>
                        {p.current_hpcl_coverage_pct}% HPCL (vs {p.competitor_share_pct}%)
                      </div>
                    </td>
                    <td className="num-col">
                      <div>
                        {(p.registered_vehicles_2w_3w / 1000).toFixed(1)}k 2W ·{' '}
                        {p.commercial_fleet_daily_transits.toLocaleString('en-IN')} CV/d
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        {p.ev_fleet_units.toLocaleString('en-IN')} EVs · {p.data_center_mw} MW DC
                      </div>
                    </td>
                    <td style={{ minWidth: 195 }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {p.sku_details.map((s) => (
                          <div key={s.sku_id} style={{ fontSize: 12 }}>
                            <span style={{ fontWeight: 500 }}>{s.name}</span>
                          </div>
                        ))}
                        <div className="mono" style={{ fontSize: 11.5, color: '#0f766e', fontWeight: 600, marginTop: 2 }}>
                          {p.starter_bundle_kl} KL kit · ₹{(p.projected_monthly_margin_inr / 100000).toFixed(2)}L/mo
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {pushed ? (
                        <span className="status-pill ok">
                          <CheckCircle2 size={13} />
                          Kit queued
                        </span>
                      ) : (
                        <button
                          className="btn-secondary"
                          disabled={busyPin === p.pincode}
                          onClick={() => handlePush(p)}
                        >
                          Push kit <Send size={12} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {data.pincodes.length > 6 && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
            <button className="btn-secondary" onClick={() => setShowAllPins((v) => !v)}>
              {showAllPins ? 'Show top 6' : `Show all ${data.pincodes.length} pincodes`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
