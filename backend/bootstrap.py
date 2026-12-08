"""Fast start-up for serverless hosting (Vercel): load a pre-trained engine instead of training on every cold start.

``python -m backend.bootstrap`` trains the demand model, runs the backtest and driver analysis once, warms the
forecast cache for every scenario, and saves everything to ``backend/artifacts/engine.pkl``.

At start-up ``load_engine()`` uses that file when it was built with the same scikit-learn / NumPy / pandas
versions; otherwise it trains from scratch, so a stale artefact can never serve a broken model.
"""

from __future__ import annotations

import pickle
import time
from pathlib import Path
from typing import Tuple

import numpy
import pandas
import sklearn

from backend.forecasting import SCENARIO_DEFINITIONS, DemandForecastEngine
from backend.intelligence import DecisionIntelligence

ARTIFACT = Path(__file__).resolve().parent / "artifacts" / "engine.pkl"


def _versions() -> dict:
    return {"sklearn": sklearn.__version__, "numpy": numpy.__version__, "pandas": pandas.__version__}


def _train() -> Tuple[DemandForecastEngine, DecisionIntelligence]:
    engine = DemandForecastEngine()
    intel = DecisionIntelligence(engine)
    for scenario in SCENARIO_DEFINITIONS:
        engine.forecast_all(horizon_weeks=6, scenario=scenario)
    intel.backtest()
    intel.global_importance()
    return engine, intel


def load_engine() -> Tuple[DemandForecastEngine, DecisionIntelligence, str]:
    """Return (engine, intelligence, source) where source is 'artifact' or 'trained'."""
    try:
        with ARTIFACT.open("rb") as fh:
            payload = pickle.load(fh)
        if payload.get("versions") == _versions():
            return payload["engine"], payload["intel"], "artifact"
    except Exception:
        pass
    engine, intel = _train()
    return engine, intel, "trained"


def build_artifact() -> Path:
    t0 = time.time()
    engine, intel = _train()
    ARTIFACT.parent.mkdir(parents=True, exist_ok=True)
    with ARTIFACT.open("wb") as fh:
        pickle.dump({"versions": _versions(), "engine": engine, "intel": intel}, fh, protocol=pickle.HIGHEST_PROTOCOL)
    print(f"Saved {ARTIFACT} ({ARTIFACT.stat().st_size / 1e6:.1f} MB) in {time.time() - t0:.1f}s with {_versions()}")
    return ARTIFACT


if __name__ == "__main__":
    build_artifact()
