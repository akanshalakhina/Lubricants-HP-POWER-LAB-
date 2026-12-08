"""Vercel entry point: exposes the FastAPI app as a Python serverless function.

All /api/* requests are rewritten here by vercel.json; the React build is served from Vercel's CDN.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.main import app  # noqa: E402,F401
