# HP LubePulse — HP Power Lab 3.0 (Track #6: Lubricants)

**Problem:** distributors restock only after shelves empty, so when an HP grade runs out the mechanic pours a rival brand, and HPCL sees the loss weeks later in secondary sales.
**Solution:** HP LubePulse senses workshop demand 4–6 weeks early, explains every alert, routes stock from the right plant, and gets the right grade to the shelf first.

![3D supply digital twin](deliverables/assets/app_v4/twin_reactive.png)

## What's in the prototype

| Screen | What it shows |
|---|---|
| **Demand Tower** | 6-week ML forecast for 16 districts × 10 HPCL grades, pre-positioning queue, **"Why?" explainer** per alert (drivers, P10–P90 band, WhatsApp message to the distributor) |
| **3D Supply Digital Twin** | Three.js twin of India: pillars = demand, fill = stock on hand, tankers = optimised plant transfers. Toggle **Forecast / Today (reactive) / With LubePulse** and play the next 6 weeks week by week |
| **Proof Lab** | Rolling-origin backtest vs today's reorder rule, Monte Carlo digital twin with a service-level slider, plant-routing LP optimiser with a capacity slider, model driver importance |
| **Micro-Markets** | 12 untapped pincodes ranked by white-space opportunity |
| **Workshop Copilot** | WhatsApp-style mechanic assistant, 1-tap restock that feeds next week's forecast, fleet oil-life monitor |
| **Business Case** | ₹-at-stake calculator, pilot impact sliders, live activity log, demo reset |
| **Pitch mode** | Guided 7-step demo (sidebar button, ← → keys) that drives the app and shows the talking point for each step |

### Headline results (simulated data)

| Check | LubePulse | Today's reactive process |
|---|---|---|
| 4-week-ahead forecast error (WMAPE, 2,560 forecasts) | **7.2%** | 16.0% |
| Plans that leave the shelf short (< 90% of real demand) | **10.6%** | 55.5% |
| Counter sales lost over 6 weeks, baseline (P98, 40 runs) | **−86%** | — |
| Counter sales lost, EV / festive / freight-surge scenarios | **−94% to −95%** | — |
| Average stock held | **~55–63% lower** (mostly by not refilling slow legacy grades) | — |
| Optimiser vs primary-plant-only routing (baseline) | serves **134.6 KL more**, protects **₹161 L** margin for **+₹3 L** freight | — |

Honest caveat shown in the app: repeating last week's sales is nearly as accurate week to week, but it under-plans growing grades. LubePulse wins on bias and on short-shelf rate.

## Backend (`backend/`, FastAPI)
- `forecasting.py`: gradient-boosted panel model (lags + VAHAN, freight, season, cluster features), 6-week recursive forecast, P90 safety stock, pre-positioning and overstock rules.
- `intelligence.py`: **decision intelligence**
  - `backtest`: rolling origin, model retrained at each origin on past data only, scored against the reactive reorder rule, 4-week moving average and naive baselines.
  - `explain`: permutation importance plus per-alert occlusion attribution and a P10–P90 band, written as a plain-language reason.
  - `simulate`: 6-week Monte Carlo inventory twin (error grows with horizon, shared district shocks, persistent per-pair model miss, all calibrated on the backtest). Reactive policy vs LubePulse weekly re-forecast and order-up-to at a chosen service level.
  - `optimize`: linear programme (SciPy HiGHS) routing pre-positioning volume across 5 blending plants under spare-capacity limits.
- `micro_market.py`, `copilot.py`, `impact.py`, `store.py` (SQLite persistence for orders, transfers and the activity log).

Key endpoints: `/api/forecast`, `/api/intel/backtest`, `/api/intel/explain`, `/api/intel/twin`, `/api/intel/optimize`, `/api/intel/alert`, `/api/micro-markets`, `/api/copilot/state`, `/api/copilot/restock`, `/api/preposition/approve`, `/api/impact`, `/api/events`, `/api/admin/reset`. Interactive docs at `/docs`.

## Frontend (`frontend/`, React + TypeScript + Vite + react-three-fiber + Recharts)
`Network3D.tsx` (3D twin), `ProofLab.tsx`, `ExplainDrawer.tsx`, `PitchMode.tsx`, `CommandTower.tsx`, `MicroMarketView.tsx`, `WorkshopCopilot.tsx`, `ImpactView.tsx`.

Useful URL parameters for demos and screenshots: `?tab=proof`, `?twin=reactive&week=4`, `?explain=1`, `?pitch=1`, `?still=1` (no auto-rotate).

## Run it

```powershell
pip install -r requirements.txt
cd frontend; npm install; npm run build; cd ..
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
Open http://127.0.0.1:8000. Before a live demo, press **Reset demo data** on the Business Case screen.

## Deploy free on Vercel

The repo is ready for Vercel (`vercel.json`, `api/index.py`, `.python-version`):
1. vercel.com → **Add New → Project** → import this GitHub repo → **Deploy** (no settings to change).
2. Vercel builds the React app to its CDN and runs FastAPI as a Python function behind `/api/*`.

The model, backtest and forecast cache are pre-trained in `backend/artifacts/engine.pkl`, so a cold start loads in a few
seconds instead of retraining. After changing the model or data code, rebuild it with `python -m backend.bootstrap`
(the app falls back to training if library versions don't match). On Vercel, demo actions are stored in the function's
temp folder, so they reset when the instance is recycled.

> All district, SKU and inventory data is simulated for the prototype. Assumptions (freight rate, plant spare capacity, error model) are named constants in `backend/intelligence.py`. The pilot replaces them with HPCL secondary-sales and plant ERP data.
