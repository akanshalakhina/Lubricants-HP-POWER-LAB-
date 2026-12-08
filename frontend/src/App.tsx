import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Compass, FlaskConical, IndianRupee, Layers, MessageSquareText, Presentation } from 'lucide-react';
import { api } from './api';
import { CommandTower } from './components/CommandTower';
import { ExplainDrawer } from './components/ExplainDrawer';
import type { TwinCue } from './components/Network3D';
import { PitchMode, type PitchStep } from './components/PitchMode';
import { ProofLab } from './components/ProofLab';
import { ImpactView } from './components/ImpactView';
import { MicroMarketView } from './components/MicroMarketView';
import { WorkshopCopilot } from './components/WorkshopCopilot';
import type {
  BacktestResponse,
  OptimizeResponse,
  TwinResponse,
  CatalogResponse,
  CopilotStateResponse,
  ForecastRecord,
  ForecastResponse,
  MicroMarketPincode,
  MicroMarketResponse,
} from './types';

type TabKey = 'tower' | 'proof' | 'micromarket' | 'copilot' | 'impact';

export function App() {
  const urlParams = new URLSearchParams(window.location.search);
  const initialTab = urlParams.get('tab');
  const validTab: TabKey =
    initialTab === 'micromarket' || initialTab === 'copilot' || initialTab === 'impact' || initialTab === 'proof'
      ? initialTab
      : 'tower';
  const initialScenario = urlParams.get('scenario') || 'baseline';
  const initialDistrict = urlParams.get('district') || '';

  const [activeTab, setActiveTab] = useState<TabKey>(validTab);
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [microMarkets, setMicroMarkets] = useState<MicroMarketResponse | null>(null);
  const [copilotState, setCopilotState] = useState<CopilotStateResponse | null>(null);

  const [scenario, setScenario] = useState<string>(initialScenario);
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>(initialDistrict);
  const [mmArchetype, setMmArchetype] = useState<string>('ALL');
  const [mmRegion, setMmRegion] = useState<string>('ALL');
  const [loadingForecast, setLoadingForecast] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [backtest, setBacktest] = useState<BacktestResponse | null>(null);
  const [twin, setTwin] = useState<TwinResponse | null>(null);
  const [optimize, setOptimize] = useState<OptimizeResponse | null>(null);
  const [explainRecord, setExplainRecord] = useState<ForecastRecord | null>(null);
  const [cue, setCue] = useState<TwinCue | null>(null);
  const [pitchIndex, setPitchIndex] = useState<number | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setRefreshKey((k) => k + 1);
    window.setTimeout(() => setToast(null), 3200);
  };

  const loadForecast = useCallback(async (sc: string) => {
    setLoadingForecast(true);
    try {
      const fc = await api.getForecast(sc);
      setForecast(fc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load forecast');
    } finally {
      setLoadingForecast(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const [cat, fc, mm, cop, bt] = await Promise.all([
          api.getCatalog(),
          api.getForecast(initialScenario),
          api.getMicroMarkets('ALL', 'ALL'),
          api.getCopilotState(),
          api.getBacktest(),
        ]);
        setBacktest(bt);
        if (urlParams.get('explain') && fc.priority_prepositions[0]) setExplainRecord(fc.priority_prepositions[0]);
        if (urlParams.get('pitch')) setPitchIndex(Math.max(0, Number(urlParams.get('pitch')) - 1));
        setCatalog(cat);
        setForecast(fc);
        setMicroMarkets(mm);
        setCopilotState(cop);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to connect to HP LubePulse API');
      }
    })();
  }, []);

  // Digital twin + optimiser feed the 3D view; refresh when the scenario or live actions change.
  useEffect(() => {
    let live = true;
    Promise.all([api.getTwin(scenario), api.getOptimize(scenario)])
      .then(([t, o]) => {
        if (!live) return;
        setTwin(t);
        setOptimize(o);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [scenario, refreshKey]);

  const handleScenarioChange = async (nextScenario: string) => {
    setScenario(nextScenario);
    await loadForecast(nextScenario);
  };

  const handleApprovePreposition = async (rec: ForecastRecord) => {
    await api.approvePreposition({
      district_id: rec.district_id,
      sku_id: rec.sku_id,
      transfer_kl: rec.preposition_kl,
      plant_id: rec.plant_id,
    });
    await loadForecast(scenario);
    notify(`Transfer scheduled: ${rec.preposition_kl} KL ${rec.sku_name} → ${rec.district_name}`);
  };

  const handleFilterMicroMarkets = async (archetype: string, region: string) => {
    setMmArchetype(archetype);
    setMmRegion(region);
    const mm = await api.getMicroMarkets(archetype, region);
    setMicroMarkets(mm);
  };

  const handlePushStarterBundle = async (p: MicroMarketPincode) => {
    const primarySku = p.sku_details[0]?.sku_id ?? 'HP-RACER-SYNTH-10W30';
    await api.triggerRestock({
      district_id: p.district_id,
      sku_id: primarySku,
      qty_cases: 18,
      workshop_name: `${p.locality} Starter Kit (${p.pincode})`,
      mechanic_name: 'Territory Micro-Market Seed',
      channel: 'Micro-Market Expansion',
    });
    const [cop, fc] = await Promise.all([api.getCopilotState(), api.getForecast(scenario)]);
    setCopilotState(cop);
    setForecast(fc);
    notify(`Starter kit pushed to ${p.locality} (${p.pincode})`);
  };

  const handleSelectAsset = async (assetId: string) => {
    const cop = await api.getCopilotState(assetId);
    setCopilotState(cop);
  };

  const handleTriggerRestock = async (payload: {
    district_id: string;
    sku_id: string;
    qty_cases: number;
    workshop_name: string;
    mechanic_name: string;
    channel?: string;
  }) => {
    await api.triggerRestock(payload);
    const [cop, fc] = await Promise.all([api.getCopilotState(copilotState?.fitment.asset_id), api.getForecast(scenario)]);
    setCopilotState(cop);
    setForecast(fc);
    notify(`Restock sent to distributor: ${payload.qty_cases} cases. W+1 forecast updated`);
  };

  const handleApproveOrder = async (orderId: string) => {
    await api.approveRestockOrder(orderId);
    const cop = await api.getCopilotState(copilotState?.fitment.asset_id);
    setCopilotState(cop);
    notify(`Order ${orderId} approved for dispatch`);
  };

  const handleResetDemo = async () => {
    await api.resetDemo();
    const [cop, fc] = await Promise.all([api.getCopilotState(), api.getForecast(scenario)]);
    setCopilotState(cop);
    setForecast(fc);
    notify('Demo data reset');
  };

  const pitchSteps: PitchStep[] = useMemo(() => {
    const crit = forecast?.kpis.critical_skus_count ?? 0;
    return [
      {
        title: 'Six weeks early',
        say: 'The Demand Tower forecasts every district and grade. Red pillars are clusters where HP grades will run out.',
        metric: `${crit} stockouts flagged`,
      },
      {
        title: "Today's process, replayed",
        say: 'Same demand, reactive reordering: watch shelves empty week by week and sales go to rival brands.',
        metric: twin ? `${twin.policies.reactive.lost_kl.toLocaleString('en-IN')} KL lost` : undefined,
      },
      {
        title: 'With LubePulse',
        say: 'Stock is pre-positioned from the forecast and re-routed across plants by the optimiser.',
        metric: twin ? `−${twin.delta.lost_sales_reduction_pct}% lost sales` : undefined,
      },
      {
        title: 'Every alert explains itself',
        say: 'Why this grade, why this cluster, the P10–P90 range, and the WhatsApp message the distributor gets.',
      },
      {
        title: 'Proven, honestly',
        say: 'Rolling backtest: the model only sees the past. It beats the reorder rule on error, bias and short shelves.',
        metric: backtest ? `${backtest.headline.ml_wmape_pct}% vs ${backtest.headline.reactive_wmape_pct}% error` : undefined,
      },
      {
        title: 'The mechanic closes the loop',
        say: "One WhatsApp tap restocks the workshop and sharpens next week's forecast.",
      },
      {
        title: 'Pays back in a quarter',
        say: 'Every 0.1% of volume kept at the counter is worth about ₹19.5 Cr a year to HPCL.',
        metric: '≈ ₹195 Cr per 1%',
      },
    ];
  }, [forecast, twin, backtest]);

  const closeExplain = useCallback(() => setExplainRecord(null), []);

  const goToPitchStep = (i: number) => {
    setPitchIndex(i);
    setExplainRecord(null);
    const nonce = Date.now();
    if (i <= 3) setActiveTab('tower');
    if (i === 0) setCue({ mode: 'forecast', play: false, nonce });
    if (i === 1) setCue({ mode: 'reactive', play: true, nonce });
    if (i === 2) setCue({ mode: 'lubepulse', play: true, nonce });
    if (i === 3 && forecast?.priority_prepositions[0]) setExplainRecord(forecast.priority_prepositions[0]);
    if (i === 4) setActiveTab('proof');
    if (i === 5) setActiveTab('copilot');
    if (i === 6) setActiveTab('impact');
    if (i <= 2) window.scrollTo({ top: 260, behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (error) {
    return (
      <div style={{ padding: 40, maxWidth: 640, margin: '60px auto' }} className="card">
        <h2 style={{ margin: 0, color: '#be123c' }}>Backend Connection Error</h2>
        <p style={{ color: '#475569' }}>{error}</p>
        <p style={{ fontSize: 13, color: '#64748b' }}>
          Start the FastAPI backend on port 8000 (`uvicorn backend.main:app --port 8000`).
        </p>
      </div>
    );
  }

  if (!catalog || !forecast || !microMarkets || !copilotState || !backtest) {
    return (
      <div style={{ padding: 48, textAlign: 'center', color: '#475569' }}>
        Initializing HP LubePulse ML forecasting engine...
      </div>
    );
  }

  const pendingInboxCount = copilotState.restock_orders.filter((o) => o.status !== 'APPROVED').length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="brand-lockup">
            <div className="brand-mark">HP</div>
            <div>
              <div className="brand-title">HP LubePulse</div>
              <div className="brand-sub">Track #6 · Lubricants</div>
            </div>
          </div>

          <div className="nav-section-label">Workspace</div>
          <nav className="nav-list">
            <button
              className={`nav-btn ${activeTab === 'tower' ? 'active' : ''}`}
              onClick={() => setActiveTab('tower')}
            >
              <Layers size={16} strokeWidth={1.6} />
              <span>Demand Tower</span>
              <span className="nav-badge">{forecast.kpis.critical_skus_count}</span>
            </button>
            <button
              className={`nav-btn ${activeTab === 'proof' ? 'active' : ''}`}
              onClick={() => setActiveTab('proof')}
            >
              <FlaskConical size={16} strokeWidth={1.6} />
              <span>Proof Lab</span>
              <span className="nav-badge ok">NEW</span>
            </button>
            <button
              className={`nav-btn ${activeTab === 'micromarket' ? 'active' : ''}`}
              onClick={() => setActiveTab('micromarket')}
            >
              <Compass size={16} strokeWidth={1.6} />
              <span>Micro-Markets</span>
              <span className="nav-badge">{microMarkets.summary.untapped_pincodes_count}</span>
            </button>
            <button
              className={`nav-btn ${activeTab === 'copilot' ? 'active' : ''}`}
              onClick={() => setActiveTab('copilot')}
            >
              <MessageSquareText size={16} strokeWidth={1.6} />
              <span>Workshop Copilot</span>
              {pendingInboxCount > 0 && <span className="nav-badge">{pendingInboxCount}</span>}
            </button>
            <button
              className={`nav-btn ${activeTab === 'impact' ? 'active' : ''}`}
              onClick={() => setActiveTab('impact')}
            >
              <IndianRupee size={16} strokeWidth={1.6} />
              <span>Business Case</span>
            </button>
          </nav>

          <button className="pitch-launch" onClick={() => goToPitchStep(0)}>
            <Presentation size={16} strokeWidth={1.8} />
            <span>Pitch mode</span>
            <kbd>← →</kbd>
          </button>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-meta-row">
            <span>Backtest error · ML / rule</span>
            <span className="mono" style={{ color: '#e2e8f0' }}>
              {backtest.headline.ml_wmape_pct} / {backtest.headline.reactive_wmape_pct}%
            </span>
          </div>
          <div className="sidebar-meta-row">
            <span>ML Holdout WMAPE</span>
            <span className="mono" style={{ color: '#e2e8f0' }}>
              {forecast.diagnostics.holdout_wmape_pct}%
            </span>
          </div>
          <div className="sidebar-meta-row">
            <span>Blending Hubs</span>
            <span className="mono" style={{ color: '#e2e8f0' }}>
              {catalog.plants.length} plants
            </span>
          </div>
          <div className="sidebar-meta-row">
            <span>Active SKUs</span>
            <span className="mono" style={{ color: '#e2e8f0' }}>
              {catalog.skus.length} grades
            </span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        {activeTab === 'tower' && (
          <CommandTower
            data={forecast}
            plants={catalog.plants}
            skus={catalog.skus}
            scenarios={catalog.scenarios}
            scenario={scenario}
            selectedDistrictId={selectedDistrictId}
            onScenarioChange={handleScenarioChange}
            onSelectDistrict={setSelectedDistrictId}
            onApprovePreposition={handleApprovePreposition}
            onExplain={setExplainRecord}
            loading={loadingForecast}
            twin={twin}
            optimize={optimize}
            cue={cue}
          />
        )}

        {activeTab === 'proof' && (
          <ProofLab
            scenario={scenario}
            scenarios={catalog.scenarios}
            onScenarioChange={handleScenarioChange}
            backtest={backtest}
            refreshKey={refreshKey}
          />
        )}

        {activeTab === 'micromarket' && (
          <MicroMarketView
            data={microMarkets}
            archetype={mmArchetype}
            region={mmRegion}
            onFilterChange={handleFilterMicroMarkets}
            onPushStarterBundle={handlePushStarterBundle}
          />
        )}

        {activeTab === 'copilot' && (
          <WorkshopCopilot
            state={copilotState}
            fitments={catalog.oem_fitments}
            districts={forecast.district_summaries}
            onSelectAsset={handleSelectAsset}
            onTriggerRestock={handleTriggerRestock}
            onApproveOrder={handleApproveOrder}
          />
        )}

        {activeTab === 'impact' && (
          <ImpactView
            scenario={scenario}
            scenarios={catalog.scenarios}
            refreshKey={refreshKey}
            onReset={handleResetDemo}
          />
        )}
      </main>
      {explainRecord && (
        <ExplainDrawer
          record={explainRecord}
          scenario={scenario}
          approved={forecast.approved_transfers.some(
            (t) => t.district_id === explainRecord.district_id && t.sku_id === explainRecord.sku_id,
          )}
          onApprove={handleApprovePreposition}
          onClose={closeExplain}
        />
      )}
      {pitchIndex !== null && (
        <PitchMode steps={pitchSteps} index={pitchIndex} onIndex={goToPitchStep} onExit={() => setPitchIndex(null)} />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export default App;
