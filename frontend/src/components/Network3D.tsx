import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Line, OrbitControls, Sparkles, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { BlendingPlant, DistrictSummary, OptimizeResponse, TwinCell, TwinResponse } from '../types';

export type ViewMode = 'forecast' | 'reactive' | 'lubepulse';
export interface TwinCue {
  mode: ViewMode;
  play: boolean;
  nonce: number;
}

interface Props {
  districts: DistrictSummary[];
  plants: BlendingPlant[];
  selectedDistrictId: string;
  onSelectDistrict: (id: string) => void;
  twin?: TwinResponse | null;
  optimize?: OptimizeResponse | null;
  cue?: TwinCue | null;
}

const K = 0.52;
const BASE_H = 0.35;
const TOP = BASE_H + 0.1;
const toXZ = (lat: number, lon: number): [number, number] => [(lon - 80.5) * K, -(lat - 21.5) * K];

const OUTLINE: [number, number][] = [
  [33.8, 74.8], [34.2, 77.5], [32.3, 78.6], [30.7, 79.8], [29.4, 80.2],
  [27.8, 82.0], [27.3, 85.0], [26.8, 88.2], [27.5, 91.8], [24.2, 92.5],
  [22.4, 90.0], [21.8, 87.9], [19.8, 85.8], [16.5, 82.2], [13.1, 80.3],
  [10.2, 79.8], [8.1, 77.5], [9.9, 76.2], [12.9, 74.8], [15.4, 73.8],
  [18.9, 72.8], [21.1, 72.7], [22.3, 69.0], [23.8, 68.5], [24.6, 71.1],
  [27.0, 70.1], [29.9, 73.8], [32.4, 74.6],
];

const COLORS = {
  crit: '#ff3b4e',
  warn: '#f5b83d',
  ok: '#2dd4a7',
  plant: '#e8b44a',
  route: '#7fb6ff',
  reroute: '#22d3ee',
};

function forecastColor(d: DistrictSummary) {
  if (d.critical_skus >= 3) return COLORS.crit;
  if (d.critical_skus > 0 || d.preposition_skus > 0) return COLORS.warn;
  return COLORS.ok;
}

// Severity = share of this cluster-week's demand lost to rival brands (Monte Carlo mean)
function lostShare(cell: TwinCell, demand: number) {
  return demand > 0 ? cell.lost / demand : 0;
}

function twinColor(cell: TwinCell, demand: number) {
  const share = lostShare(cell, demand);
  if (share >= 0.02) return COLORS.crit;
  if (share >= 0.003) return COLORS.warn;
  return COLORS.ok;
}

function shortName(name: string) {
  return name.split(' (')[0];
}

/* ------------------------------------------------------------------ */
/* Scene pieces                                                        */
/* ------------------------------------------------------------------ */
function IndiaSlab() {
  const geom = useMemo(() => {
    const shape = new THREE.Shape();
    OUTLINE.forEach(([lat, lon], i) => {
      const [x, z] = toXZ(lat, lon);
      if (i === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: BASE_H, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.08, bevelSegments: 3 });
  }, []);
  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      <mesh geometry={geom} receiveShadow castShadow>
        <meshStandardMaterial color="#123a68" metalness={0.35} roughness={0.5} />
      </mesh>
      <lineSegments position={[0, 0, BASE_H + 0.07]}>
        <edgesGeometry args={[geom, 30]} />
        <lineBasicMaterial color="#5fa8ff" transparent opacity={0.6} />
      </lineSegments>
    </group>
  );
}

interface PillarProps {
  d: DistrictSummary;
  height: number;
  fill: number;
  color: string;
  beacon: boolean;
  beam?: boolean;
  glass: boolean;
  selected: boolean;
  tip: React.ReactNode;
  onSelect: () => void;
}

function Pillar({ d, height, fill, color, beacon, beam = false, glass, selected, tip, onSelect }: PillarProps) {
  const [hover, setHover] = useState(false);
  const coreRef = useRef<THREE.Mesh>(null);
  const glassRef = useRef<THREE.Mesh>(null);
  const capRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const cur = useRef({ h: height, f: fill, s: 1 });
  const [x, z] = toXZ(d.lat, d.lon);

  useFrame(({ clock }, dt) => {
    const k = 1 - Math.pow(0.004, dt);
    const c = cur.current;
    c.h += (height - c.h) * k;
    c.f += (fill - c.f) * k;
    c.s += ((selected || hover ? 1.2 : 1) - c.s) * k;
    const fh = Math.max(0.03, c.h * c.f);
    if (glassRef.current) {
      glassRef.current.scale.set(c.s, c.h, c.s);
      glassRef.current.position.y = TOP + c.h / 2;
    }
    if (coreRef.current) {
      coreRef.current.scale.set(c.s, fh, c.s);
      coreRef.current.position.y = TOP + fh / 2;
    }
    if (capRef.current) capRef.current.position.y = TOP + c.h + 0.012;
    const t = (clock.getElapsedTime() * 0.8 + x) % 1;
    if (ringRef.current) {
      ringRef.current.scale.setScalar(1 + t * 1.9);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - t);
    }
    if (beamRef.current) {
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.25 * Math.sin(clock.getElapsedTime() * 6 + x);
      beamRef.current.position.y = TOP + c.h + 1.1;
    }
  });

  const events = {
    onPointerOver: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHover(false);
      document.body.style.cursor = 'auto';
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onSelect();
    },
  };

  return (
    <group position={[x, 0, z]}>
      {glass && (
        <mesh ref={glassRef} {...events}>
          <cylinderGeometry args={[0.2, 0.2, 1, 28, 1, true]} />
          <meshStandardMaterial color="#a9c8ff" transparent opacity={hover || selected ? 0.32 : 0.2} metalness={0.1} roughness={0.1} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      <mesh ref={coreRef} castShadow {...(glass ? {} : events)}>
        <cylinderGeometry args={glass ? [0.15, 0.15, 1, 24] : [0.17, 0.2, 1, 24]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={selected || hover ? 0.85 : 0.4} metalness={0.3} roughness={0.35} />
      </mesh>
      {glass && (
        <mesh ref={capRef} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.15, 0.22, 28]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
      )}
      {beacon && (
        <>
          <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, TOP + 0.02, 0]}>
            <ringGeometry args={[0.24, 0.31, 40]} />
            <meshBasicMaterial color={COLORS.crit} transparent opacity={0.5} side={THREE.DoubleSide} />
          </mesh>
          {beam && (
            <mesh ref={beamRef}>
              <cylinderGeometry args={[0.035, 0.09, 2.2, 12, 1, true]} />
              <meshBasicMaterial color={COLORS.crit} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
        </>
      )}
      <Html position={[0, TOP + height + 0.3, 0]} center distanceFactor={8.5} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`n3d-tag ${selected ? 'sel' : ''}`}>{d.name.slice(0, 4).toUpperCase()}</div>
      </Html>
      {(hover || selected) && (
        <Html position={[0, TOP + height + 1.0, 0]} center distanceFactor={9} zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
          <div className="n3d-tip">{tip}</div>
        </Html>
      )}
    </group>
  );
}

function Plant({ p, utilisation }: { p: BlendingPlant; utilisation: number | null }) {
  const [x, z] = toXZ(p.lat, p.lon);
  const level = utilisation === null ? 0.6 : Math.min(1, utilisation / 100);
  return (
    <group position={[x, TOP, z]}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 0.5, 6, 1, true]} />
        <meshStandardMaterial color="#0b2545" metalness={0.6} roughness={0.3} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, (0.48 * level) / 2 + 0.01, 0]}>
        <cylinderGeometry args={[0.27, 0.27, Math.max(0.02, 0.48 * level), 6]} />
        <meshStandardMaterial color={COLORS.plant} emissive={COLORS.plant} emissiveIntensity={0.55} />
      </mesh>
      <mesh position={[0, 0.51, 0]}>
        <cylinderGeometry args={[0.33, 0.33, 0.03, 6]} />
        <meshStandardMaterial color="#f6d58a" emissive="#f6d58a" emissiveIntensity={0.4} />
      </mesh>
      <Html position={[0, 0.85, 0]} center distanceFactor={8} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className="n3d-tag plant">
          ◆ {p.name.replace(/^HPCL\s*/i, '').split(' ')[0].replace(',', '')}
          {utilisation !== null && <span className="n3d-util"> {Math.round(utilisation)}%</span>}
        </div>
      </Html>
    </group>
  );
}

function Route({
  from,
  to,
  color,
  width,
  tankers,
  dashed,
  highlight,
}: {
  from: [number, number];
  to: [number, number];
  color: string;
  width: number;
  tankers: number;
  dashed: boolean;
  highlight: boolean;
}) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const { curve, points } = useMemo(() => {
    const a = new THREE.Vector3(from[0], BASE_H + 0.62, from[1]);
    const b = new THREE.Vector3(to[0], BASE_H + 0.2, to[1]);
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 0.6 + a.distanceTo(b) * 0.28;
    const c = new THREE.QuadraticBezierCurve3(a, mid, b);
    return { curve: c, points: c.getPoints(48) };
  }, [from, to]);
  const offset = useMemo(() => Math.random(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = (clock.getElapsedTime() * 0.22 + offset + i / Math.max(1, tankers)) % 1;
      m.position.copy(curve.getPoint(t));
      curve.getPoint(Math.min(1, t + 0.01), tmp);
      m.lookAt(tmp);
    });
  });

  return (
    <group>
      <Line
        points={points}
        color={highlight ? '#ffffff' : color}
        lineWidth={highlight ? width + 1.2 : width}
        transparent
        opacity={highlight ? 0.95 : dashed ? 0.35 : 0.75}
        dashed={dashed}
        dashSize={0.15}
        gapSize={0.1}
      />
      {Array.from({ length: tankers }).map((_, i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <boxGeometry args={[0.09, 0.09, 0.22]} />
          <meshStandardMaterial color={highlight ? '#ffffff' : color} emissive={color} emissiveIntensity={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function CameraRig({ target }: { target: [number, number] | null }) {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const goal = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (!controls) return;
    if (target) goal.set(target[0], 0.6, target[1] + 0.4);
    else goal.set(0, 0, 1.1);
    controls.target.lerp(goal, 1 - Math.pow(0.05, dt));
    controls.update();
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Main component                                                      */
/* ------------------------------------------------------------------ */
export default function Network3D({ districts, plants, selectedDistrictId, onSelectDistrict, twin, optimize, cue }: Props) {
  const params = new URLSearchParams(window.location.search);
  const narrow = window.innerWidth < 720;
  const [spin, setSpin] = useState(() => !params.has('still'));
  const [mode, setMode] = useState<ViewMode>(() => {
    const m = params.get('twin');
    return m === 'reactive' || m === 'lubepulse' ? m : 'forecast';
  });
  const [week, setWeek] = useState<number>(() => Number(params.get('week') ?? 0) || 0);
  const [playing, setPlaying] = useState(false);
  const horizon = twin?.horizon_weeks ?? 6;
  const twinOn = mode !== 'forecast' && !!twin;

  useEffect(() => {
    if (!cue) return;
    setMode(cue.mode);
    if (cue.play) {
      setWeek(0);
      setPlaying(true);
    }
  }, [cue]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setWeek((w) => {
        if (w >= horizon) {
          setPlaying(false);
          return w;
        }
        return w + 1;
      });
    }, 1150);
    return () => window.clearInterval(id);
  }, [playing, horizon]);

  const cells = useMemo(() => {
    const map = new Map<string, TwinResponse['timeline'][number]>();
    twin?.timeline.forEach((c) => map.set(`${c.district_id}:${c.week}`, c));
    return map;
  }, [twin]);

  const maxF = Math.max(1, ...districts.map((d) => d.forecast_6w_kl));
  const maxWeekly = useMemo(() => Math.max(1, ...(twin?.timeline.map((c) => c.demand_kl) ?? [1])), [twin]);

  const cumulative = useMemo(() => {
    if (!twin) return null;
    const acc = { reactive: 0, lubepulse: 0, demand: 0, stockR: 0, stockL: 0 };
    twin.timeline.forEach((c) => {
      if (c.week >= 1 && c.week <= week) {
        acc.reactive += c.reactive.lost;
        acc.lubepulse += c.lubepulse.lost;
        acc.demand += c.demand_kl;
      }
      if (c.week === week) {
        acc.stockR += c.reactive.stockout_skus;
        acc.stockL += c.lubepulse.stockout_skus;
      }
    });
    return acc;
  }, [twin, week]);

  const utilisation = useMemo(() => {
    const m = new Map<string, number>();
    optimize?.plants.forEach((p) => m.set(p.plant_id, p.utilisation_pct));
    return m;
  }, [optimize]);

  const selected = districts.find((d) => d.district_id === selectedDistrictId);
  const plantById = useMemo(() => new Map(plants.map((p) => [p.id, p])), [plants]);
  const distById = useMemo(() => new Map(districts.map((d) => [d.district_id, d])), [districts]);
  const maxFlow = Math.max(1, ...(optimize?.flows.map((f) => f.kl) ?? [1]));

  const routes = useMemo(() => {
    if (optimize && mode !== 'reactive') {
      return optimize.flows
        .filter((f) => f.kl >= 1)
        .map((f) => {
          const p = plantById.get(f.plant_id);
          const d = distById.get(f.district_id);
          if (!p || !d) return null;
          return {
            key: `${f.plant_id}-${f.district_id}`,
            from: toXZ(p.lat, p.lon),
            to: toXZ(d.lat, d.lon),
            color: f.is_primary ? COLORS.route : COLORS.reroute,
            width: 0.8 + (f.kl / maxFlow) * 2.6,
            tankers: Math.max(1, Math.round((f.kl / maxFlow) * 4)),
            dashed: false,
            district: f.district_id,
          };
        })
        .filter(Boolean) as {
          key: string; from: [number, number]; to: [number, number]; color: string; width: number; tankers: number; dashed: boolean; district: string;
        }[];
    }
    return districts
      .map((d) => {
        const p = plantById.get(d.primary_plant_id);
        if (!p) return null;
        return {
          key: `primary-${d.district_id}`,
          from: toXZ(p.lat, p.lon),
          to: toXZ(d.lat, d.lon),
          color: COLORS.route,
          width: 1,
          tankers: mode === 'reactive' ? 0 : 1,
          dashed: true,
          district: d.district_id,
        };
      })
      .filter(Boolean) as {
        key: string; from: [number, number]; to: [number, number]; color: string; width: number; tankers: number; dashed: boolean; district: string;
      }[];
  }, [optimize, mode, districts, plantById, distById, maxFlow]);

  const totals = useMemo(() => ({
    crit: districts.filter((d) => d.critical_skus >= 3).length,
    kl: districts.reduce((s, d) => s + d.forecast_6w_kl, 0),
  }), [districts]);

  const subtitle = {
    forecast: 'Pillar height = 6-week ML forecast · colour = stockout risk · tankers = optimised plant transfers',
    reactive: "Today's process: distributors reorder only after the shelf empties. Glass = weekly demand, fill = stock on hand",
    lubepulse: 'With LubePulse: stock is pre-positioned from the forecast. Glass = weekly demand, fill = stock on hand',
  }[mode];

  return (
    <div className="n3d-wrap">
      <Canvas shadows dpr={[1, 2]} camera={{ position: narrow ? [0, 19, 24] : [0, 13.8, 17.2], fov: narrow ? 46 : 38 }} gl={{ preserveDrawingBuffer: true, antialias: true }}>
        <color attach="background" args={['#06142b']} />
        <fog attach="fog" args={['#06142b', 20, 40]} />
        <ambientLight intensity={0.55} />
        <directionalLight position={[6, 12, 6]} intensity={1.3} castShadow shadow-mapSize={[1024, 1024]} />
        <pointLight position={[-6, 5, -4]} intensity={30} color="#3b82f6" />
        <pointLight position={[6, 4, 6]} intensity={14} color="#d91e2a" />
        <Stars radius={70} depth={30} count={1400} factor={3} saturation={0} fade speed={0.5} />
        <Sparkles count={70} scale={[18, 3, 18]} size={2.2} speed={0.25} opacity={0.5} color="#5fa8ff" position={[0, 1.6, 0.5]} />
        <gridHelper args={[40, 40, '#16325c', '#0e2547']} position={[0, -0.01, 0]} />
        <group position={[0, 0, 0.4]}>
          <IndiaSlab />
          {routes.map((r) => (
            <Route key={r.key} from={r.from} to={r.to} color={r.color} width={r.width} tankers={r.tankers} dashed={r.dashed} highlight={r.district === selectedDistrictId} />
          ))}
          {plants.map((p) => (
            <Plant key={p.id} p={p} utilisation={optimize && mode !== 'reactive' ? utilisation.get(p.id) ?? 0 : null} />
          ))}
          {districts.map((d) => {
            const isSel = d.district_id === selectedDistrictId;
            const onSelect = () => onSelectDistrict(isSel ? '' : d.district_id);
            if (twinOn) {
              const c = cells.get(`${d.district_id}:${week}`);
              if (!c) return null;
              const cell = c[mode as 'reactive' | 'lubepulse'];
              const height = 0.4 + (c.demand_kl / maxWeekly) * 2.6;
              const cover = c.demand_kl > 0 ? cell.stock / c.demand_kl : 0;
              const fill = Math.min(1, cover / 2);
              const color = week === 0 ? forecastColor(d) : twinColor(cell, c.demand_kl);
              const severe = lostShare(cell, c.demand_kl) >= 0.01;
              return (
                <Pillar
                  key={d.district_id}
                  d={d}
                  height={height}
                  fill={fill}
                  color={color}
                  beacon={severe}
                  beam={severe}
                  glass
                  selected={isSel}
                  onSelect={onSelect}
                  tip={
                    <>
                      <strong>{shortName(d.name)} · {week === 0 ? 'Today' : `Week +${week}`}</strong>
                      <span>Demand {c.demand_kl.toLocaleString('en-IN')} KL/wk · stock {cell.stock.toLocaleString('en-IN')} KL</span>
                      <span>Cover {cover.toFixed(1)} weeks</span>
                      <span style={{ color: cell.lost > 0.05 ? COLORS.crit : '#0f766e' }}>
                        {cell.lost > 0.05
                          ? `${cell.lost.toFixed(1)} KL lost (${(lostShare(cell, c.demand_kl) * 100).toFixed(1)}% of demand)`
                          : 'All grades on shelf'}
                      </span>
                    </>
                  }
                />
              );
            }
            const color = forecastColor(d);
            return (
              <Pillar
                key={d.district_id}
                d={d}
                height={0.4 + (d.forecast_6w_kl / maxF) * 2.6}
                fill={1}
                color={color}
                beacon={d.critical_skus >= 3}
                glass={false}
                selected={isSel}
                onSelect={onSelect}
                tip={
                  <>
                    <strong>{shortName(d.name)}</strong>
                    <span>{d.forecast_6w_kl.toLocaleString('en-IN')} KL · 6-wk forecast</span>
                    <span style={{ color }}>{d.critical_skus} critical · {d.preposition_skus} pre-position</span>
                    <span>₹{d.at_risk_margin_lakhs.toFixed(1)}L margin at risk</span>
                  </>
                }
              />
            );
          })}
        </group>
        <OrbitControls makeDefault enablePan={false} minDistance={7} maxDistance={narrow ? 34 : 26} maxPolarAngle={Math.PI / 2.25} autoRotate={spin && !selected} autoRotateSpeed={0.55} target={[0, 0, 1.1]} />
        <CameraRig target={selected ? toXZ(selected.lat, selected.lon) : null} />
      </Canvas>

      <div className="n3d-overlay n3d-head">
        <div className="n3d-title">
          3D Supply Digital Twin
          <span className={`n3d-mode-chip ${mode}`}>{mode === 'forecast' ? 'Forecast' : mode === 'reactive' ? 'Today · reactive' : 'With LubePulse'}</span>
        </div>
        <div className="n3d-sub">{subtitle}</div>
      </div>

      <div className="n3d-overlay n3d-stats">
        {twinOn && cumulative ? (
          <>
            <div>
              <b style={{ color: mode === 'reactive' ? COLORS.crit : COLORS.ok }}>
                {(mode === 'reactive' ? cumulative.reactive : cumulative.lubepulse).toLocaleString('en-IN', { maximumFractionDigits: 0 })} KL
              </b>
              <span>lost to rivals so far</span>
            </div>
            <div>
              <b style={{ color: COLORS.warn }}>{(mode === 'reactive' ? cumulative.stockR : cumulative.stockL).toFixed(1)}</b>
              <span>grades out this week (avg)</span>
            </div>
            <div>
              <b>
                {cumulative.demand > 0
                  ? (100 - ((mode === 'reactive' ? cumulative.reactive : cumulative.lubepulse) / cumulative.demand) * 100).toFixed(1)
                  : '100.0'}%
              </b>
              <span>fill rate to date</span>
            </div>
          </>
        ) : (
          <>
            <div><b>{totals.kl.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</b><span>KL forecast, 6 weeks</span></div>
            <div><b style={{ color: COLORS.crit }}>{totals.crit}</b><span>clusters at high risk</span></div>
            <div><b style={{ color: COLORS.plant }}>{plants.length}</b><span>blending plants</span></div>
          </>
        )}
      </div>

      {twinOn && cumulative && week > 0 && (
        <div className="n3d-overlay n3d-versus">
          <div className="vs-row">
            <span>Reactive</span>
            <div className="vs-bar"><i style={{ width: '100%', background: COLORS.crit }} /></div>
            <b>{cumulative.reactive.toFixed(0)} KL lost</b>
          </div>
          <div className="vs-row">
            <span>LubePulse</span>
            <div className="vs-bar">
              <i style={{ width: `${cumulative.reactive > 0 ? (cumulative.lubepulse / cumulative.reactive) * 100 : 0}%`, background: COLORS.ok }} />
            </div>
            <b>{cumulative.lubepulse.toFixed(0)} KL lost</b>
          </div>
        </div>
      )}

      <div className="n3d-overlay n3d-controls">
        <div className="n3d-seg" role="tablist" aria-label="3D view mode">
          {(['forecast', 'reactive', 'lubepulse'] as ViewMode[]).map((m) => (
            <button
              key={m}
              className={mode === m ? 'on' : ''}
              disabled={m !== 'forecast' && !twin}
              onClick={() => setMode(m)}
            >
              {m === 'forecast' ? 'Forecast' : m === 'reactive' ? 'Today (reactive)' : 'With LubePulse'}
            </button>
          ))}
        </div>
        {mode !== 'forecast' && (
          <div className="n3d-timeline">
            <button
              className="n3d-play"
              onClick={() => {
                if (week >= horizon) setWeek(0);
                setPlaying((p) => !p);
              }}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? '❚❚' : '▶'}
            </button>
            <input
              type="range"
              min={0}
              max={horizon}
              step={1}
              value={week}
              onChange={(e) => {
                setPlaying(false);
                setWeek(Number(e.target.value));
              }}
              aria-label="Simulation week"
            />
            <span className="mono">{week === 0 ? 'Today' : `W+${week}`}</span>
          </div>
        )}
      </div>

      <div className="n3d-overlay n3d-legend">
        <span><i style={{ background: COLORS.crit }} />{twinOn ? '2%+ of demand lost' : '3+ critical SKUs'}</span>
        <span><i style={{ background: COLORS.warn }} />{twinOn ? 'Minor shortfall' : 'Needs pre-positioning'}</span>
        <span><i style={{ background: COLORS.ok }} />{twinOn ? 'All grades on shelf' : 'Healthy'}</span>
        <span><i style={{ background: COLORS.plant, borderRadius: 2 }} />Plant (fill = capacity used)</span>
        {optimize && mode !== 'reactive' && <span><i style={{ background: COLORS.reroute, borderRadius: 2 }} />Optimiser re-route</span>}
      </div>
      <button className="n3d-overlay n3d-btn" onClick={() => setSpin((v) => !v)}>{spin ? 'Pause rotation' : 'Auto-rotate'}</button>
      <div className="n3d-overlay n3d-hint">Drag to orbit · scroll to zoom · click a pillar to fly to it</div>
    </div>
  );
}
