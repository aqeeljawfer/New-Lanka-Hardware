"""Launch the New Lanka Hardware Billing & Inventory system (Python 3.8+)."""
from __future__ import annotations

import argparse
import os
import threading
import webbrowser
from http.server import ThreadingHTTPServer

from backend.api import HardwareRequestHandler
from backend.db import DB_PATH, init_db


def main() -> None:
    default_host = os.environ.get("HOST", "127.0.0.1")
    default_port = int(os.environ.get("PORT", "8766"))

    parser = argparse.ArgumentParser(description="New Lanka Hardware - Billing & Inventory")
    parser.add_argument("--host", default=default_host)
    parser.add_argument("--port", type=int, default=default_port)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    init_db(DB_PATH)

    try:
        server = ThreadingHTTPServer((args.host, args.port), HardwareRequestHandler)
    except OSError as exc:
        print(f"Unable to start: {exc}\nClose the previous instance or choose another --port.")
        return

    display_host = "127.0.0.1" if args.host == "0.0.0.0" else args.host
    url = f"http://{display_host}:{server.server_port}/"
    print("NEW LANKA HARDWARE - BILLING & INVENTORY SYSTEM", flush=True)
    print(f"URL:      {url}", flush=True)
    print(f"Bind:     {args.host}:{server.server_port}", flush=True)
    print(f"Database: {DB_PATH}", flush=True)
    print("Press Ctrl+C to stop.", flush=True)

    if not args.no_browser and not os.environ.get("PORT"):
        threading.Timer(0.3, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServer stopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
