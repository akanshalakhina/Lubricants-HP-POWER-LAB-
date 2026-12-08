import React, { useState } from 'react';
import { Activity, CheckCircle2, MessageSquare, Send, Wrench } from 'lucide-react';
import type {
  CopilotStateResponse,
  DistrictSummary,
  FleetHealthItem,
  OEMFitment,
} from '../types';

interface WorkshopCopilotProps {
  state: CopilotStateResponse;
  fitments: OEMFitment[];
  districts: DistrictSummary[];
  onSelectAsset: (assetId: string) => Promise<void>;
  onTriggerRestock: (payload: {
    district_id: string;
    sku_id: string;
    qty_cases: number;
    workshop_name: string;
    mechanic_name: string;
    channel?: string;
  }) => Promise<void>;
  onApproveOrder: (orderId: string) => Promise<void>;
}

export const WorkshopCopilot: React.FC<WorkshopCopilotProps> = ({
  state,
  fitments,
  districts,
  onSelectAsset,
  onTriggerRestock,
  onApproveOrder,
}) => {
  const [selectedAssetId, setSelectedAssetId] = useState<string>(state.fitment.asset_id);
  const [districtId, setDistrictId] = useState<string>('PUNE');
  const [workshopName, setWorkshopName] = useState<string>('Chakan Pro Bike & Fleet Point');
  const [mechanicName, setMechanicName] = useState<string>('Sagar Patil');
  const [qtyCases, setQtyCases] = useState<number>(16);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [lastOrderMsg, setLastOrderMsg] = useState<string | null>(null);
  const [bookedFleets, setBookedFleets] = useState<Set<string>>(new Set());

  const fit = state.fitment;
  const isHourAsset =
    fit.category.includes('Tractor') ||
    fit.category.includes('Industrial') ||
    fit.category.includes('Data Center');
  const drainUnit = isHourAsset ? 'hrs' : 'km';

  const handleAssetChange = async (assetId: string) => {
    setSelectedAssetId(assetId);
    setLastOrderMsg(null);
    await onSelectAsset(assetId);
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fit.recommended_sku_id) return;
    setSubmitting(true);
    try {
      await onTriggerRestock({
        district_id: districtId,
        sku_id: fit.recommended_sku_id,
        qty_cases: qtyCases,
        workshop_name: workshopName,
        mechanic_name: mechanicName,
        channel: 'WhatsApp 1-Tap Bot',
      });
      setLastOrderMsg(
        `Sent ${qtyCases} cases of ${fit.sku_name ?? fit.recommended_sku_id} to ${districtId} distributor. Demand Tower W+1 updated.`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFleetPrebook = async (f: FleetHealthItem) => {
    await onTriggerRestock({
      district_id: f.district_id,
      sku_id: f.sku_id,
      qty_cases: 12,
      workshop_name: f.operator,
      mechanic_name: `Telemetry Trigger (${f.fleet_unit_id})`,
      channel: 'Fleet RUL Auto-Trigger',
    });
    setBookedFleets((prev) => new Set(prev).add(f.fleet_unit_id));
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Connected Workshop &amp; Fleet Copilot</h1>
          <p className="page-subtitle">
            Turns mechanic grade lookup into 1-tap distributor restocks and predictive fleet / EV-thermal oil-change triggers
          </p>
        </div>
      </div>

      <div className="split-12">
        {/* LEFT: Mobile WhatsApp / PWA Workshop Simulator (5 cols) */}
        <div className="col-5">
          <div className="phone-frame">
            <div className="phone-topbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    backgroundColor: '#d91e2a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  HP
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>HP Mechanic Saathi</div>
                  <div style={{ fontSize: 11.5, opacity: 0.85 }}>Verified WhatsApp Workshop Bot</div>
                </div>
              </div>
              <MessageSquare size={16} />
            </div>

            <div className="phone-chat-canvas">
              {/* Step 1: Mechanic picks vehicle/machine */}
              <div className="chat-bubble user">
                <label
                  htmlFor="copilot-asset-select"
                  style={{ display: 'block', fontSize: 11.5, color: '#475569', marginBottom: 4 }}
                >
                  Mechanic vehicle / asset lookup
                </label>
                <select
                  id="copilot-asset-select"
                  name="copilot_asset"
                  className="select-control"
                  style={{ width: '100%' }}
                  value={selectedAssetId}
                  onChange={(e) => handleAssetChange(e.target.value)}
                  aria-label="Select vehicle or industrial asset"
                >
                  {fitments.map((f) => (
                    <option key={f.asset_id} value={f.asset_id}>
                      {f.category}: {f.vehicle_model}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Instant OEM-to-HPCL Match */}
              <div className="chat-bubble bot">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 600, color: '#0b2545' }}>{fit.sku_name}</span>
                  <span className="mono" style={{ fontSize: 11.5, color: '#0f766e', fontWeight: 600 }}>
                    +{fit.mechanic_reward_pts} HP pts
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: '#334155', marginBottom: 8 }}>
                  Spec: <span className="mono">{fit.viscosity_or_spec}</span> · Pack: {fit.pack_size_label} · Drain:{' '}
                  <span className="tnum">
                    {fit.drain_interval_km.toLocaleString('en-IN')} {drainUnit}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: '#475569',
                    padding: '8px 10px',
                    backgroundColor: '#f8fafc',
                    borderRadius: 6,
                    border: '1px solid rgba(15,23,42,0.06)',
                  }}
                >
                  {fit.technical_rationale}
                </div>
              </div>

              {/* Step 3: 1-Tap Low-Stock Restock Form */}
              <form className="chat-bubble bot" onSubmit={handleRestockSubmit} style={{ width: '100%', maxWidth: '100%' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Wrench size={14} color="#d91e2a" />
                  1-Tap Low-Stock Restock Trigger
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 8 }}>
                  <div>
                    <label
                      htmlFor="restock-district"
                      style={{ fontSize: 11.5, color: '#64748b', display: 'block', marginBottom: 3 }}
                    >
                      Cluster
                    </label>
                    <select
                      id="restock-district"
                      name="district_id"
                      className="select-control"
                      style={{ width: '100%' }}
                      value={districtId}
                      onChange={(e) => setDistrictId(e.target.value)}
                    >
                      {districts.map((d) => (
                        <option key={d.district_id} value={d.district_id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="restock-qty"
                      style={{ fontSize: 11.5, color: '#64748b', display: 'block', marginBottom: 3 }}
                    >
                      Cases / Drums
                    </label>
                    <input
                      id="restock-qty"
                      name="qty_cases"
                      type="number"
                      min={1}
                      max={100}
                      className="input-control"
                      style={{ width: '100%' }}
                      value={qtyCases}
                      onChange={(e) => setQtyCases(Number(e.target.value) || 1)}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                  <div>
                    <label
                      htmlFor="restock-workshop"
                      style={{ fontSize: 11.5, color: '#64748b', display: 'block', marginBottom: 3 }}
                    >
                      Workshop name
                    </label>
                    <input
                      id="restock-workshop"
                      name="workshop_name"
                      className="input-control"
                      style={{ width: '100%' }}
                      placeholder="Workshop name"
                      value={workshopName}
                      onChange={(e) => setWorkshopName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="restock-mechanic"
                      style={{ fontSize: 11.5, color: '#64748b', display: 'block', marginBottom: 3 }}
                    >
                      Mechanic name
                    </label>
                    <input
                      id="restock-mechanic"
                      name="mechanic_name"
                      className="input-control"
                      style={{ width: '100%' }}
                      placeholder="Mechanic name"
                      value={mechanicName}
                      onChange={(e) => setMechanicName(e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="btn-accent" style={{ width: '100%' }} disabled={submitting}>
                  <Send size={14} />
                  {submitting ? 'Dispatching...' : `Send 1-Tap Restock (${qtyCases} cases)`}
                </button>
              </form>

              {lastOrderMsg && (
                <div className="chat-bubble user">
                  <strong>Confirmed:</strong> {lastOrderMsg}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: Live Distributor Inbox + Fleet Oil Health Monitor (7 cols) */}
        <div className="col-7" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Live Distributor Order Inbox */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Live Distributor Restock Inbox</h2>
                <p className="card-caption">
                  Incoming 1-tap workshop triggers &amp; auto-replenishments routed to territory distributors
                </p>
              </div>
              <span className="mono" style={{ fontSize: 12, color: '#0b2545' }}>
                {state.restock_orders.length} active triggers
              </span>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Workshop &amp; Channel</th>
                    <th>HPCL SKU</th>
                    <th className="num-col">Volume</th>
                    <th className="num-col">Value</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {state.restock_orders.slice(0, 6).map((o) => (
                    <tr key={o.order_id}>
                      <td>
                        <div className="mono" style={{ fontWeight: 600, fontSize: 12 }}>{o.order_id}</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{o.created_at}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{o.workshop_name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>
                          {o.district_name} · {o.channel}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{o.sku_name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{o.distributor_name}</div>
                      </td>
                      <td className="num-col">
                        <div>{o.qty_cases} cases</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{o.volume_kl} KL</div>
                      </td>
                      <td className="num-col" style={{ fontWeight: 600 }}>
                        ₹{o.order_value_inr.toLocaleString('en-IN')}
                      </td>
                      <td>
                        {o.status === 'APPROVED' ? (
                          <span className="status-pill ok">
                            <CheckCircle2 size={13} />
                            Approved
                          </span>
                        ) : (
                          <button
                            className="btn-secondary"
                            onClick={() => onApproveOrder(o.order_id)}
                          >
                            Approve dispatch
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Predictive Fleet Oil-Condition & EV-Thermal RUL Monitor */}
          <div className="card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Fleet Oil-Health &amp; EV / Thermal RUL Monitor</h2>
                <p className="card-caption">
                  Software-estimated Remaining Useful Oil Life (RUL) from duty-cycle, idle %, ambient temp &amp; dielectric stress
                </p>
              </div>
              <Activity size={16} color="#0b2545" />
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Fleet / Thermal Asset</th>
                    <th>Lubricant Grade</th>
                    <th className="num-col">Oil RUL</th>
                    <th>Condition Signal</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {state.fleet_health.map((f) => {
                    const booked = bookedFleets.has(f.fleet_unit_id);
                    const barColor =
                      f.rul_pct <= 14 ? '#be123c' : f.rul_pct <= 28 ? '#b45309' : '#0f766e';
                    return (
                      <tr key={f.fleet_unit_id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{f.operator}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            <span className="mono">{f.fleet_unit_id}</span> · {f.asset_type}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{f.sku_name}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            Est. service in {f.days_to_service} days
                          </div>
                        </td>
                        <td className="num-col" style={{ minWidth: 110 }}>
                          <div style={{ fontWeight: 600, color: barColor }}>{f.rul_pct}%</div>
                          <div
                            style={{
                              width: '100%',
                              height: 6,
                              borderRadius: 3,
                              backgroundColor: '#e2e8f0',
                              marginTop: 4,
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${f.rul_pct}%`,
                                height: '100%',
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                        </td>
                        <td style={{ fontSize: 12, color: '#334155' }}>
                          <div>{f.soot_or_dielectric_stress}</div>
                          <div style={{ color: '#64748b' }}>
                            Load {f.load_factor_pct}% · {f.avg_ambient_c}°C
                          </div>
                        </td>
                        <td>
                          {booked ? (
                            <span className="status-pill ok">
                              <CheckCircle2 size={13} />
                              Pre-booked
                            </span>
                          ) : f.urgency !== 'NOMINAL' ? (
                            <button
                              className="btn-secondary"
                              onClick={() => handleFleetPrebook(f)}
                            >
                              Pre-book drum
                            </button>
                          ) : (
                            <span className="status-pill ok">Nominal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
