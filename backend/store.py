"""SQLite persistence for LubePulse operational state (restock orders, plant transfers, activity log).

Uses only the Python standard library so the prototype runs anywhere. The database path defaults to
``data/lubepulse.db`` at the repo root and can be overridden with the ``LUBEPULSE_DB`` environment variable
(tests point it at a temporary file).
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime
from pathlib import Path
from typing import List, Optional

_DEFAULT_DB = Path(__file__).resolve().parent.parent / "data" / "lubepulse.db"
if os.environ.get("VERCEL"):
    # Serverless file systems are read-only except the temp folder (per-instance, reset on cold start).
    import tempfile

    _DEFAULT_DB = Path(tempfile.gettempdir()) / "lubepulse.db"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS restock_orders (
    order_id   TEXT PRIMARY KEY,
    created_ts TEXT NOT NULL,
    status     TEXT NOT NULL,
    payload    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS transfers (
    transfer_id TEXT PRIMARY KEY,
    created_ts  TEXT NOT NULL,
    payload     TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    created_ts TEXT NOT NULL,
    kind       TEXT NOT NULL,
    message    TEXT NOT NULL,
    payload    TEXT NOT NULL
);
"""


class Store:
    def __init__(self, path: Optional[str] = None) -> None:
        self.path = Path(path or os.environ.get("LUBEPULSE_DB") or _DEFAULT_DB)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.executescript(_SCHEMA)
            self._conn.commit()

    # ---------- restock orders ----------
    def save_order(self, order: dict) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO restock_orders (order_id, created_ts, status, payload) VALUES (?, ?, ?, ?)",
                (order["order_id"], _now(), order["status"], json.dumps(order)),
            )
            self._conn.commit()

    def load_orders(self) -> List[dict]:
        with self._lock:
            rows = self._conn.execute("SELECT payload FROM restock_orders ORDER BY created_ts DESC").fetchall()
        return [json.loads(r["payload"]) for r in rows]

    # ---------- plant transfers ----------
    def save_transfer(self, transfer: dict) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO transfers (transfer_id, created_ts, payload) VALUES (?, ?, ?)",
                (transfer["transfer_id"], _now(), json.dumps(transfer)),
            )
            self._conn.commit()

    def load_transfers(self) -> List[dict]:
        with self._lock:
            rows = self._conn.execute("SELECT payload FROM transfers ORDER BY created_ts DESC").fetchall()
        return [json.loads(r["payload"]) for r in rows]

    # ---------- activity log ----------
    def log_event(self, kind: str, message: str, payload: Optional[dict] = None) -> dict:
        ts = _now()
        with self._lock:
            cur = self._conn.execute(
                "INSERT INTO events (created_ts, kind, message, payload) VALUES (?, ?, ?, ?)",
                (ts, kind, message, json.dumps(payload or {})),
            )
            self._conn.commit()
        return {"id": cur.lastrowid, "created_ts": ts, "kind": kind, "message": message}

    def recent_events(self, limit: int = 25) -> List[dict]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, created_ts, kind, message FROM events ORDER BY id DESC LIMIT ?", (limit,)
            ).fetchall()
        return [dict(r) for r in rows]

    def reset(self) -> None:
        with self._lock:
            self._conn.executescript("DELETE FROM restock_orders; DELETE FROM transfers; DELETE FROM events;")
            self._conn.commit()


def _now() -> str:
    return datetime.now().isoformat(timespec="microseconds")
