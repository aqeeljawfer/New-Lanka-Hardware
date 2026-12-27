"""Vercel Python Serverless Function entrypoint for /api/* routes."""
from __future__ import annotations

import os
import sys
from pathlib import Path

# Ensure project root is on sys.path so `backend.*` imports resolve
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.api import HardwareRequestHandler
from backend.db import init_db

# Vercel's deployment filesystem is read-only; /tmp is writable per-instance.
VERCEL_DB_PATH = Path(os.environ.get("NLH_DB_PATH", "/tmp/new_lanka_hardware.db"))


class handler(HardwareRequestHandler):
    """Vercel BaseHTTPRequestHandler entrypoint."""

    db_path = VERCEL_DB_PATH
    dist_dir = ROOT_DIR / "dist"

    def __init__(self, *args, **kwargs):
        init_db(self.db_path)
        super().__init__(*args, **kwargs)
