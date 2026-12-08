import React from 'react';
import type { BlendingPlant, DistrictSummary } from '../types';

interface IndiaClusterMapProps {
  districts: DistrictSummary[];
  plants: BlendingPlant[];
  selectedDistrictId: string;
  onSelectDistrict: (districtId: string) => void;
}

// Equirectangular projection calibrated for India bounds (67.5E..92.5E, 7.0N..34.5N)
function projectPoint(lat: number, lon: number): { x: number; y: number } {
  const minLon = 67.5;
  const maxLon = 92.5;
  const minLat = 7.0;
  const maxLat = 34.5;
  const width = 460;
  const height = 440;
  const pad = 28;

  const x = pad + ((lon - minLon) / (maxLon - minLon)) * (width - pad * 2);
  const y = height - pad - ((lat - minLat) / (maxLat - minLat)) * (height - pad * 2);
  return { x, y };
}

const INDIA_OUTLINE_COORDS: [number, number][] = [
  [33.8, 74.8], [34.2, 77.5], [32.3, 78.6], [30.7, 79.8], [29.4, 80.2],
  [27.8, 82.0], [27.3, 85.0], [26.8, 88.2], [27.5, 91.8], [24.2, 92.5],
  [22.4, 90.0], [21.8, 87.9], [19.8, 85.8], [16.5, 82.2], [13.1, 80.3],
  [10.2, 79.8], [8.1, 77.5], [9.9, 76.2], [12.9, 74.8], [15.4, 73.8],
  [18.9, 72.8], [21.1, 72.7], [22.3, 69.0], [23.8, 68.5], [24.6, 71.1],
  [27.0, 70.1], [29.9, 73.8], [32.4, 74.6], [33.8, 74.8],
];

const INDIA_PATH =
  INDIA_OUTLINE_COORDS.map((pt, i) => {
    const { x, y } = projectPoint(pt[0], pt[1]);
    return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ') + ' Z';

// Explicit label offsets & slight visual separation so closely spaced clusters (BLR/HOSU/CHEN, PUNE/NASH/SURAT, BHIW/BAHADURGARH) never overlap
const DISTRICT_LABELS: Record<
  string,
  { code: string; dx: number; dy: number; anchor: 'start' | 'end' | 'middle'; nudgeX?: number; nudgeY?: number }
> = {
  LUDHIANA: { code: 'LUDH', dx: -11, dy: -4, anchor: 'end' },
  BHIWADI: { code: 'BHIW', dx: -12, dy: -5, anchor: 'end', nudgeX: -6, nudgeY: -2 },
  JAIPUR: { code: 'JAIP', dx: -12, dy: 8, anchor: 'end', nudgeY: 4 },
  LUCKNOW: { code: 'LUCK', dx: 12, dy: 4, anchor: 'start' },
  AHMEDABAD: { code: 'AHMD', dx: -12, dy: -2, anchor: 'end' },
  INDORE: { code: 'INDO', dx: 12, dy: -4, anchor: 'start' },
  SURAT: { code: 'SURA', dx: -13, dy: -8, anchor: 'end', nudgeX: -4, nudgeY: -4 },
  NASHIK: { code: 'NASH', dx: 13, dy: -7, anchor: 'start', nudgeX: 6, nudgeY: -3 },
  PUNE: { code: 'PUNE', dx: 13, dy: 12, anchor: 'start', nudgeX: 7, nudgeY: 6 },
  NAGPUR: { code: 'NAGP', dx: 12, dy: 4, anchor: 'start' },
  JAMSHEDPUR: { code: 'JSR', dx: -13, dy: 4, anchor: 'end', nudgeX: -5 },
  HYDERABAD: { code: 'HYDE', dx: 12, dy: -2, anchor: 'start' },
  VIJAYAWADA: { code: 'VJA', dx: 12, dy: 6, anchor: 'start' },
  BENGALURU: { code: 'BLR', dx: -14, dy: -6, anchor: 'end', nudgeX: -8, nudgeY: -6 },
  HOSUR: { code: 'HOSU', dx: -13, dy: 14, anchor: 'end', nudgeX: 2, nudgeY: 11 },
  CHENNAI: { code: 'CHEN', dx: 14, dy: 11, anchor: 'start', nudgeX: 3, nudgeY: 7 },
};

const PLANT_LABELS: Record<string, { dx: number; dy: number; anchor: 'start' | 'end' }> = {
  BAHADURGARH: { dx: 10, dy: -8, anchor: 'start' },
  SILVASSA: { dx: -11, dy: 5, anchor: 'end' },
  MAZGAON: { dx: -11, dy: 9, anchor: 'end' },
  ENNORE: { dx: 11, dy: -10, anchor: 'start' },
  KOLKATA: { dx: 11, dy: 4, anchor: 'start' },
};

export const IndiaClusterMap: React.FC<IndiaClusterMapProps> = ({
  districts,
  plants,
  selectedDistrictId,
  onSelectDistrict,
}) => {
  const selectedDistrict = districts.find((d) => d.district_id === selectedDistrictId);
  const selectedPlant = selectedDistrict
    ? plants.find((p) => p.id === selectedDistrict.primary_plant_id)
    : undefined;

  const districtPos = (d: DistrictSummary) => {
    const base = projectPoint(d.lat, d.lon);
    const cfg = DISTRICT_LABELS[d.district_id];
    return {
      x: base.x + (cfg?.nudgeX ?? 0),
      y: base.y + (cfg?.nudgeY ?? 0),
    };
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          borderRadius: '10px',
          padding: '10px',
          position: 'relative',
        }}
      >
        <svg viewBox="0 0 460 440" style={{ width: '100%', height: 'auto', display: 'block' }}>
          {[110, 220, 330].map((pos) => (
            <React.Fragment key={pos}>
              <line x1={pos} y1={16} x2={pos} y2={424} stroke="rgba(15,23,42,0.04)" strokeWidth={1} />
              <line x1={16} y1={pos} x2={444} y2={pos} stroke="rgba(15,23,42,0.04)" strokeWidth={1} />
            </React.Fragment>
          ))}

          <path d={INDIA_PATH} fill="#eef2f6" stroke="#cbd5e1" strokeWidth={1.4} strokeLinejoin="round" />

          {districts.map((d) => {
            const p = plants.find((pl) => pl.id === d.primary_plant_id);
            if (!p) return null;
            const pPt = projectPoint(p.lat, p.lon);
            const dPt = districtPos(d);
            const isActive = d.district_id === selectedDistrictId;
            return (
              <line
                key={`link-${d.district_id}`}
                x1={pPt.x}
                y1={pPt.y}
                x2={dPt.x}
                y2={dPt.y}
                stroke={isActive ? '#0b2545' : 'rgba(15, 23, 42, 0.10)'}
                strokeWidth={isActive ? 1.8 : 0.9}
                strokeDasharray={isActive ? '4 3' : '2 3'}
                pointerEvents="none"
              />
            );
          })}

          {plants.map((p) => {
            const { x, y } = projectPoint(p.lat, p.lon);
            const isHighlighted = selectedPlant?.id === p.id;
            const lcfg = PLANT_LABELS[p.id] ?? { dx: 10, dy: 3, anchor: 'start' as const };
            return (
              <g key={p.id} transform={`translate(${x}, ${y})`} pointerEvents="none">
                <polygon
                  points="0,-6 6,0 0,6 -6,0"
                  fill={isHighlighted ? '#0b2545' : '#334155'}
                  stroke="#ffffff"
                  strokeWidth={1.4}
                />
                <text
                  x={lcfg.dx}
                  y={lcfg.dy}
                  textAnchor={lcfg.anchor}
                  fontSize="8.5"
                  fontWeight={isHighlighted ? 600 : 500}
                  fill="#334155"
                  fontFamily="JetBrains Mono, monospace"
                  style={{ paintOrder: 'stroke', stroke: '#f8fafc', strokeWidth: 2.5, strokeLinejoin: 'round' }}
                >
                  {p.id}
                </text>
              </g>
            );
          })}

          {districts.map((d) => {
            const { x, y } = districtPos(d);
            const isSelected = d.district_id === selectedDistrictId;
            const hasCritical = d.critical_skus > 0;
            const fill = hasCritical ? '#d91e2a' : d.preposition_skus > 0 ? '#b45309' : '#0f766e';
            const radius = Math.min(10.5, Math.max(6, 5.2 + d.forecast_6w_kl / 160));
            const lcfg = DISTRICT_LABELS[d.district_id] ?? {
              code: d.district_id.slice(0, 4),
              dx: 10,
              dy: 3,
              anchor: 'start' as const,
            };

            return (
              <g
                key={d.district_id}
                transform={`translate(${x}, ${y})`}
                style={{ cursor: 'pointer' }}
                role="button"
                aria-label={`Filter cluster ${d.name}`}
                onClick={() => onSelectDistrict(isSelected ? '' : d.district_id)}
              >
                <circle r={13} fill="transparent" />
                {isSelected && <circle r={radius + 4.5} fill="none" stroke="#0b2545" strokeWidth={1.8} />}
                <circle r={radius} fill={fill} fillOpacity={0.9} stroke="#ffffff" strokeWidth={1.5} />
                <text
                  x={lcfg.dx}
                  y={lcfg.dy}
                  textAnchor={lcfg.anchor}
                  fontSize="9.5"
                  fontWeight={isSelected ? 700 : 600}
                  fill="#0f172a"
                  style={{ paintOrder: 'stroke', stroke: '#f8fafc', strokeWidth: 3, strokeLinejoin: 'round' }}
                >
                  {lcfg.code}
                </text>
              </g>
            );
          })}
        </svg>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginTop: '8px',
            paddingTop: '10px',
            borderTop: '1px solid rgba(15, 23, 42, 0.08)',
            fontSize: '12px',
            color: '#475569',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#d91e2a' }} />
            Critical stockout risk
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#b45309' }} />
            Pre-position due
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#0f766e' }} />
            Healthy cover
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              style={{
                width: 8,
                height: 8,
                background: '#0b2545',
                transform: 'rotate(45deg)',
                display: 'inline-block',
              }}
            />
            HPCL blending plant
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label htmlFor="map-district-select" style={{ fontSize: 12, color: '#64748b', whiteSpace: 'nowrap' }}>
          Cluster focus
        </label>
        <select
          id="map-district-select"
          name="map_district_filter"
          className="select-control"
          style={{ width: '100%', height: 32, fontSize: 12.5 }}
          value={selectedDistrictId}
          onChange={(e) => onSelectDistrict(e.target.value)}
        >
          <option value="">All 16 Indian hubs</option>
          {districts.map((d) => (
            <option key={d.district_id} value={d.district_id}>
              {d.name} ({d.critical_skus} critical)
            </option>
          ))}
        </select>
      </div>

      {selectedDistrict && (
        <div
          style={{
            padding: '10px 12px',
            backgroundColor: '#eff2f6',
            borderRadius: '10px',
            fontSize: '12.5px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ fontWeight: 600, color: '#0f172a' }}>
              {selectedDistrict.name} · {selectedDistrict.distributor_name}
            </div>
            <div style={{ color: '#475569', marginTop: '2px' }}>
              Feed: <span className="mono">{selectedDistrict.primary_plant_id}</span> ·{' '}
              <span className="tnum">{selectedDistrict.active_workshops}</span> workshops ·{' '}
              <span className="tnum">{selectedDistrict.ev_penetration_pct}%</span> EV mix
            </div>
          </div>
          <button className="btn-secondary" onClick={() => onSelectDistrict('')} style={{ flexShrink: 0 }}>
            Reset
          </button>
        </div>
      )}
    </div>
  );
};
