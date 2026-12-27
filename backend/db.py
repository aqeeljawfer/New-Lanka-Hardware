"""SQLite database layer for New Lanka Hardware."""
from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "new_lanka_hardware.db"

DEFAULT_STORE_SETTINGS = {
    "store_name": "New Lanka Hardware",
    "short_name": "NLH",
    "tagline": "Hardware & Building Materials",
    "address": "Colombo Road, Sri Lanka",
    "phone": "+94 11 234 5678",
    "receipt_footer": "Thank you for shopping at New Lanka Hardware!",
    "currency_symbol": "Rs.",
    "invoice_prefix": "INV-",
    "purchase_prefix": "PUR-",
}

SEED_PRODUCTS = [
    # Building Materials
    ("BM001", "8901001001", "Portland Cement 50 kg", "Building Materials", "bag", 2150.0, 2450.0, 50.0, 10.0),
    ("BM002", "8901001002", "Tor Steel Bar 10 mm (12 m)", "Building Materials", "length", 1780.0, 2050.0, 60.0, 15.0),
    ("BM003", "8901001003", "Tor Steel Bar 12 mm (12 m)", "Building Materials", "length", 2520.0, 2890.0, 40.0, 10.0),
    ("BM004", "8901001004", "GI Binding Wire", "Building Materials", "kg", 540.0, 680.0, 25.0, 5.0),
    ("BM005", "8901001005", "Concrete Block 4 inch", "Building Materials", "pcs", 85.0, 110.0, 400.0, 80.0),
    ("BM006", "8901001006", "Concrete Block 6 inch", "Building Materials", "pcs", 115.0, 145.0, 300.0, 60.0),
    ("BM007", "8901001007", "Plywood Sheet 12 mm (8x4 ft)", "Building Materials", "sheet", 6800.0, 7950.0, 14.0, 4.0),
    ("BM008", "8901001008", "Corrugated GI Roofing Sheet (8 ft)", "Building Materials", "sheet", 2650.0, 3200.0, 24.0, 6.0),
    ("BM009", "8901001009", "Waterproofing Compound 1 kg", "Building Materials", "pack", 950.0, 1280.0, 18.0, 5.0),
    ("BM010", "8901001010", "Tile Adhesive 20 kg", "Building Materials", "bag", 1450.0, 1850.0, 22.0, 5.0),
    # Plumbing
    ("PL001", "8902001001", "PVC Pipe 1 inch (4 m)", "Plumbing", "length", 890.0, 1180.0, 36.0, 8.0),
    ("PL002", "8902001002", "PVC Pipe 1/2 inch (4 m)", "Plumbing", "length", 480.0, 650.0, 50.0, 10.0),
    ("PL003", "8902001003", "PVC Pipe 2 inch (4 m)", "Plumbing", "length", 1650.0, 2150.0, 24.0, 6.0),
    ("PL004", "8902001004", "PVC Elbow 1 inch", "Plumbing", "pcs", 65.0, 95.0, 120.0, 20.0),
    ("PL005", "8902001005", "PVC Tee Joint 1 inch", "Plumbing", "pcs", 85.0, 125.0, 80.0, 15.0),
    ("PL006", "8902001006", "PVC Solvent Cement 100 ml", "Plumbing", "tin", 320.0, 450.0, 30.0, 8.0),
    ("PL007", "8902001007", "Brass Ball Valve 1 inch", "Plumbing", "pcs", 1450.0, 1890.0, 18.0, 5.0),
    ("PL008", "8902001008", "Brass Water Tap 1/2 inch", "Plumbing", "pcs", 780.0, 1050.0, 25.0, 6.0),
    ("PL009", "8902001009", "PTFE Thread Seal Tape", "Plumbing", "roll", 45.0, 80.0, 90.0, 15.0),
    ("PL010", "8902001010", "Silicone Sealant 280 ml", "Plumbing", "tube", 720.0, 980.0, 16.0, 5.0),
    # Electrical
    ("EL001", "8903001001", "PVC Electrical Wire 2.5 mm", "Electrical", "m", 135.0, 185.0, 150.0, 25.0),
    ("EL002", "8903001002", "PVC Electrical Wire 1.5 mm", "Electrical", "m", 90.0, 125.0, 200.0, 30.0),
    ("EL003", "8903001003", "PVC Electrical Wire 1.0 mm", "Electrical", "m", 65.0, 95.0, 200.0, 30.0),
    ("EL004", "8903001004", "13A Wall Socket Outlet", "Electrical", "pcs", 620.0, 850.0, 35.0, 8.0),
    ("EL005", "8903001005", "1-Gang Wall Light Switch", "Electrical", "pcs", 310.0, 450.0, 45.0, 10.0),
    ("EL006", "8903001006", "2-Gang Wall Light Switch", "Electrical", "pcs", 460.0, 650.0, 30.0, 8.0),
    ("EL007", "8903001007", "LED Bulb 12W Daylight", "Electrical", "pcs", 420.0, 590.0, 40.0, 10.0),
    ("EL008", "8903001008", "LED Tube Light 18W (4 ft)", "Electrical", "pcs", 950.0, 1350.0, 20.0, 5.0),
    ("EL009", "8903001009", "MCB Circuit Breaker 16A", "Electrical", "pcs", 950.0, 1290.0, 20.0, 5.0),
    ("EL010", "8903001010", "PVC Conduit Pipe 20 mm (3 m)", "Electrical", "length", 240.0, 340.0, 40.0, 10.0),
    ("EL011", "8903001011", "Electrical Insulation Tape", "Electrical", "roll", 75.0, 120.0, 60.0, 12.0),
    ("EL012", "8903001012", "4-Way Extension Cord (3 m)", "Electrical", "pcs", 1450.0, 1950.0, 15.0, 4.0),
    # Painting
    ("PT001", "8904001001", "Interior Emulsion Paint 4 L (White)", "Painting", "tin", 4850.0, 5950.0, 16.0, 4.0),
    ("PT002", "8904001002", "Exterior Weatherguard Paint 4 L", "Painting", "tin", 6900.0, 8400.0, 10.0, 3.0),
    ("PT003", "8904001003", "Wood & Metal Primer 1 L", "Painting", "tin", 1450.0, 1850.0, 14.0, 4.0),
    ("PT004", "8904001004", "Enamel Gloss Paint 1 L", "Painting", "tin", 1650.0, 2150.0, 12.0, 4.0),
    ("PT005", "8904001005", "Paint Thinner / Turpentine 1 L", "Painting", "bottle", 480.0, 680.0, 20.0, 5.0),
    ("PT006", "8904001006", "Paint Brush 2 inch", "Painting", "pcs", 220.0, 340.0, 30.0, 6.0),
    ("PT007", "8904001007", "Paint Brush 4 inch", "Painting", "pcs", 450.0, 650.0, 22.0, 5.0),
    ("PT008", "8904001008", "Paint Roller 9 inch with Tray", "Painting", "set", 890.0, 1250.0, 12.0, 4.0),
    ("PT009", "8904001009", "Wall Putty 5 kg", "Painting", "bag", 780.0, 1050.0, 20.0, 5.0),
    ("PT010", "8904001010", "Sandpaper #120 Sheet", "Painting", "sheet", 65.0, 110.0, 80.0, 15.0),
    # Hand Tools
    ("HT001", "8905001001", "Claw Hammer 16 oz", "Hand Tools", "pcs", 1150.0, 1550.0, 15.0, 4.0),
    ("HT002", "8905001002", "Combination Pliers 8 inch", "Hand Tools", "pcs", 980.0, 1350.0, 14.0, 4.0),
    ("HT003", "8905001003", "Screwdriver Set (6 pcs)", "Hand Tools", "set", 1350.0, 1850.0, 10.0, 3.0),
    ("HT004", "8905001004", "Adjustable Wrench 10 inch", "Hand Tools", "pcs", 1250.0, 1690.0, 12.0, 3.0),
    ("HT005", "8905001005", "Hacksaw Frame with Blade", "Hand Tools", "pcs", 850.0, 1190.0, 14.0, 4.0),
    ("HT006", "8905001006", "Measuring Tape 5 m", "Hand Tools", "pcs", 680.0, 950.0, 18.0, 5.0),
    ("HT007", "8905001007", "Spirit Level 24 inch", "Hand Tools", "pcs", 1450.0, 1950.0, 8.0, 3.0),
    ("HT008", "8905001008", "Mason Trowel 6 inch", "Hand Tools", "pcs", 650.0, 920.0, 15.0, 4.0),
    # Power Tool Accessories
    ("PTX01", "8906001001", "Angle Grinder Cutting Disc 4 inch", "Power Tool Accessories", "pcs", 210.0, 320.0, 50.0, 10.0),
    ("PTX02", "8906001002", "Diamond Tile Cutting Blade 4 inch", "Power Tool Accessories", "pcs", 890.0, 1250.0, 15.0, 4.0),
    ("PTX03", "8906001003", "Masonry Drill Bit Set (5 pcs)", "Power Tool Accessories", "set", 950.0, 1350.0, 12.0, 4.0),
    # Fasteners & Safety
    ("FS001", "8907001001", "Hex Bolt & Nut M10", "Fasteners", "pcs", 32.0, 50.0, 250.0, 40.0),
    ("FS002", "8907001002", "Wood Screws 2 inch", "Fasteners", "pcs", 10.0, 18.0, 300.0, 50.0),
    ("FS003", "8907001003", "Concrete Nails 2.5 inch", "Fasteners", "kg", 620.0, 850.0, 20.0, 5.0),
    ("FS004", "8907001004", "Wire Nails 3 inch", "Fasteners", "kg", 480.0, 650.0, 25.0, 5.0),
    ("FS005", "8907001005", "Heavy Duty Padlock 50 mm", "Fasteners", "pcs", 1250.0, 1690.0, 16.0, 4.0),
    ("FS006", "8907001006", "Door Hinges 4 inch (Pair)", "Fasteners", "pair", 420.0, 620.0, 24.0, 6.0),
    ("FS007", "8907001007", "Safety Gloves (Heavy Duty)", "Safety", "pair", 240.0, 380.0, 20.0, 5.0),
    ("FS008", "8907001008", "Safety Goggles (Clear)", "Safety", "pcs", 350.0, 550.0, 18.0, 5.0),
]

ROLE_NAMES = {
    "cashier": "Cashier",
    "admin": "Admin",
    "real": "Real Admin",
    "super": "Super Admin",
}

ROLE_PERMISSIONS = {
    "cashier": {"billing": True},
    "admin": {
        "dashboard": True,
        "billing": True,
        "products": True,
        "purchase": True,
        "purchases": True,
        "sales": True,
    },
    "real": {
        "dashboard": True,
        "billing": True,
        "products": True,
        "purchase": True,
        "purchases": True,
        "sales": True,
        "valuation": True,
        "snapshots": True,
    },
    "super": {
        "dashboard": True,
        "billing": True,
        "products": True,
        "purchase": True,
        "purchases": True,
        "sales": True,
        "valuation": True,
        "snapshots": True,
        "roles": True,
        "users": True,
        "settings": True,
    },
}

PROTECTED_PAGES = {
    "cashier": [],
    "admin": ["dashboard"],
    "real": ["dashboard", "sales", "valuation", "snapshots"],
    "super": list(ROLE_PERMISSIONS["super"].keys()),
}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def uid() -> str:
    return str(uuid.uuid4())


def round2(value: float) -> float:
    return round(float(value) + 1e-12, 2)


def round3(value: float) -> float:
    return round(float(value) + 1e-12, 3)


@contextmanager
def get_conn(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path = DB_PATH) -> None:
    """Create tables and seed initial store settings, users, and sample products if empty."""
    from .auth import hash_password

    with get_conn(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS role_config (
                role TEXT NOT NULL,
                feature TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                PRIMARY KEY (role, feature)
            );

            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                full_name TEXT NOT NULL,
                role TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS products (
                id TEXT PRIMARY KEY,
                sku TEXT NOT NULL UNIQUE COLLATE NOCASE,
                barcode TEXT NOT NULL DEFAULT '',
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                unit TEXT NOT NULL,
                cost REAL NOT NULL DEFAULT 0,
                price REAL NOT NULL DEFAULT 0,
                stock REAL NOT NULL DEFAULT 0,
                alert REAL NOT NULL DEFAULT 5,
                active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sales (
                id TEXT PRIMARY KEY,
                invoice_no TEXT NOT NULL UNIQUE,
                date TEXT NOT NULL,
                customer TEXT NOT NULL,
                payment TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Paid',
                paid_at TEXT,
                created_by_user_id TEXT,
                created_by_name TEXT NOT NULL,
                created_by_role TEXT NOT NULL,
                subtotal REAL NOT NULL,
                item_discount REAL NOT NULL DEFAULT 0,
                bill_discount REAL NOT NULL DEFAULT 0,
                discount REAL NOT NULL DEFAULT 0,
                total REAL NOT NULL,
                tendered REAL,
                change_amount REAL,
                notes TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sale_lines (
                id TEXT PRIMARY KEY,
                sale_id TEXT NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
                product_id TEXT NOT NULL,
                sku TEXT NOT NULL,
                name TEXT NOT NULL,
                unit TEXT NOT NULL,
                qty REAL NOT NULL,
                price REAL NOT NULL,
                cost REAL NOT NULL DEFAULT 0,
                item_discount_mode TEXT NOT NULL DEFAULT 'fixed',
                item_discount_value REAL NOT NULL DEFAULT 0,
                discount_amount REAL NOT NULL DEFAULT 0,
                net_amount REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS held_sales (
                id TEXT PRIMARY KEY,
                saved_at TEXT NOT NULL,
                created_by_name TEXT NOT NULL,
                draft_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS purchases (
                id TEXT PRIMARY KEY,
                bill_no TEXT NOT NULL UNIQUE,
                date TEXT NOT NULL,
                supplier TEXT NOT NULL,
                reference TEXT NOT NULL DEFAULT '',
                payment TEXT NOT NULL,
                total REAL NOT NULL,
                created_by_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS purchase_lines (
                id TEXT PRIMARY KEY,
                purchase_id TEXT NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
                product_id TEXT NOT NULL,
                sku TEXT NOT NULL,
                name TEXT NOT NULL,
                unit TEXT NOT NULL,
                qty REAL NOT NULL,
                cost REAL NOT NULL,
                price REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS snapshots (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL,
                basis TEXT NOT NULL,
                total REAL NOT NULL,
                created_by_name TEXT NOT NULL,
                created_at TEXT NOT NULL,
                lines_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sequences (
                name TEXT PRIMARY KEY,
                value INTEGER NOT NULL DEFAULT 1
            );
            """
        )

        # Seed default settings
        for k, v in DEFAULT_STORE_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (k, str(v)),
            )

        # Seed sequences
        conn.execute("INSERT OR IGNORE INTO sequences (name, value) VALUES ('sale', 1)")
        conn.execute("INSERT OR IGNORE INTO sequences (name, value) VALUES ('purchase', 1)")

        # Seed default users if no users exist
        user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if user_count == 0:
            now = utc_now()
            default_users = [
                ("owner", "Super Admin (Owner)", "super", "admin123"),
                ("realadmin", "Real Admin", "real", "real123"),
                ("manager", "Store Manager", "admin", "manager123"),
                ("cashier", "Counter Cashier", "cashier", "cashier123"),
            ]
            for username, full_name, role, pw in default_users:
                conn.execute(
                    """
                    INSERT INTO users (id, username, full_name, role, password_hash, active, created_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?)
                    """,
                    (uid(), username, full_name, role, hash_password(pw), now),
                )

        # Seed sample products if products table is empty and not explicitly cleared
        seeded_flag = conn.execute(
            "SELECT value FROM settings WHERE key = '_seeded_products'"
        ).fetchone()
        if not seeded_flag:
            now = utc_now()
            for idx, item in enumerate(SEED_PRODUCTS, start=1):
                sku, barcode, name, cat, unit, cost, price, stock, alert = item
                conn.execute(
                    """
                    INSERT OR IGNORE INTO products
                    (id, sku, barcode, name, category, unit, cost, price, stock, alert, active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (f"p{idx}", sku, barcode, name, cat, unit, cost, price, stock, alert, now, now),
                )
            conn.execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES ('_seeded_products', '1')"
            )


def get_settings(conn: sqlite3.Connection) -> dict[str, Any]:
    rows = conn.execute("SELECT key, value FROM settings WHERE key NOT LIKE '\\_%' ESCAPE '\\'").fetchall()
    result = dict(DEFAULT_STORE_SETTINGS)
    for row in rows:
        result[row["key"]] = row["value"]
    return result


def get_role_config(conn: sqlite3.Connection) -> dict[str, dict[str, bool]]:
    rows = conn.execute("SELECT role, feature, enabled FROM role_config").fetchall()
    cfg: dict[str, dict[str, bool]] = {}
    for row in rows:
        cfg.setdefault(row["role"], {})[row["feature"]] = bool(row["enabled"])
    return cfg


def role_can(conn: sqlite3.Connection, role: str, feature: str) -> bool:
    if not ROLE_PERMISSIONS.get(role, {}).get(feature):
        return False
    if feature in PROTECTED_PAGES.get(role, []):
        return True
    row = conn.execute(
        "SELECT enabled FROM role_config WHERE role = ? AND feature = ?",
        (role, feature),
    ).fetchone()
    return True if row is None else bool(row["enabled"])


def next_sequence(conn: sqlite3.Connection, name: str) -> int:
    row = conn.execute("SELECT value FROM sequences WHERE name = ?", (name,)).fetchone()
    val = int(row["value"]) if row else 1
    conn.execute(
        "INSERT OR REPLACE INTO sequences (name, value) VALUES (?, ?)",
        (name, val + 1),
    )
    return val
