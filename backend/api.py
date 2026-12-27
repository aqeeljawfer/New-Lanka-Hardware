"""HTTP REST API handler for New Lanka Hardware."""
from __future__ import annotations

import json
import sqlite3
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from .auth import (
    SESSION_COOKIE,
    SESSION_TTL_HOURS,
    create_session,
    delete_session,
    extract_token,
    get_session_user,
    hash_password,
    is_full_financial,
    is_super,
    user_can,
    verify_password,
)
from .db import (
    DB_PATH,
    DEFAULT_STORE_SETTINGS,
    PROTECTED_PAGES,
    ROLE_NAMES,
    ROLE_PERMISSIONS,
    get_conn,
    get_role_config,
    get_settings,
    next_sequence,
    round2,
    round3,
    uid,
    utc_now,
)


def _sale_row_to_dict(
    conn: sqlite3.Connection, row: sqlite3.Row, include_financials: bool
) -> dict[str, Any]:
    lines_rows = conn.execute(
        "SELECT * FROM sale_lines WHERE sale_id = ? ORDER BY rowid", (row["id"],)
    ).fetchall()

    if include_financials:
        lines = [
            {
                "id": lr["product_id"],
                "sku": lr["sku"],
                "name": lr["name"],
                "unit": lr["unit"],
                "qty": lr["qty"],
                "price": lr["price"],
                "itemDiscountMode": lr["item_discount_mode"],
                "itemDiscountValue": lr["item_discount_value"],
                "discountAmount": lr["discount_amount"],
                "netAmount": lr["net_amount"],
            }
            for lr in lines_rows
        ]
        return {
            "id": row["id"],
            "no": row["invoice_no"],
            "date": row["date"],
            "customer": row["customer"],
            "payment": row["payment"],
            "status": row["status"],
            "paidAt": row["paid_at"],
            "createdByName": row["created_by_name"],
            "createdByRole": row["created_by_role"],
            "subtotal": row["subtotal"],
            "itemDiscount": row["item_discount"],
            "billDiscount": row["bill_discount"],
            "discount": row["discount"],
            "total": row["total"],
            "tendered": row["tendered"],
            "changeAmount": row["change_amount"],
            "notes": row["notes"],
            "lines": lines,
        }

    # Operational view for non-financial roles
    return {
        "id": row["id"],
        "no": row["invoice_no"],
        "date": row["date"],
        "customer": row["customer"],
        "payment": row["payment"],
        "status": row["status"],
        "createdByName": row["created_by_name"],
        "createdByRole": row["created_by_role"],
        "lineCount": len(lines_rows),
        "lines": [
            {
                "id": lr["product_id"],
                "sku": lr["sku"],
                "name": lr["name"],
                "unit": lr["unit"],
                "qty": lr["qty"],
            }
            for lr in lines_rows
        ],
    }


def _purchase_row_to_dict(conn: sqlite3.Connection, row: sqlite3.Row) -> dict[str, Any]:
    lines_rows = conn.execute(
        "SELECT * FROM purchase_lines WHERE purchase_id = ? ORDER BY rowid", (row["id"],)
    ).fetchall()
    return {
        "id": row["id"],
        "no": row["bill_no"],
        "date": row["date"],
        "supplier": row["supplier"],
        "reference": row["reference"],
        "payment": row["payment"],
        "total": row["total"],
        "createdByName": row["created_by_name"],
        "lines": [
            {
                "id": lr["product_id"],
                "sku": lr["sku"],
                "name": lr["name"],
                "unit": lr["unit"],
                "qty": lr["qty"],
                "cost": lr["cost"],
                "price": lr["price"],
            }
            for lr in lines_rows
        ],
    }


def _product_row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "sku": row["sku"],
        "barcode": row["barcode"],
        "name": row["name"],
        "category": row["category"],
        "unit": row["unit"],
        "cost": row["cost"],
        "price": row["price"],
        "stock": row["stock"],
        "alert": row["alert"],
        "active": bool(row["active"]),
    }


class HardwareRequestHandler(SimpleHTTPRequestHandler):
    """Serves static frontend assets and /api/* endpoints."""

    dist_dir: Path = Path(__file__).resolve().parent.parent / "dist"
    db_path: Path = DB_PATH

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(self.dist_dir), **kwargs)

    def log_message(self, format: str, *args: Any) -> None:
        # Keep terminal output clean and concise
        return

    def _send_json(
        self,
        payload: Any,
        status: int = HTTPStatus.OK,
        extra_headers: list[tuple[str, str]] | None = None,
    ) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > 10 * 1024 * 1024:
            raise ValueError("Invalid request body size.")
        raw = self.rfile.read(length)
        data = json.loads(raw.decode("utf-8"))
        if not isinstance(data, dict):
            raise ValueError("Expected JSON object.")
        return data

    def _require_auth(self, conn: sqlite3.Connection) -> dict[str, Any] | None:
        user = get_session_user(conn, self.headers)
        if not user:
            self._send_json({"error": "Authentication required."}, HTTPStatus.UNAUTHORIZED)
            return None
        return user

    def _require_feature(
        self, conn: sqlite3.Connection, user: dict[str, Any], feature: str
    ) -> bool:
        if not user_can(conn, user, feature):
            self._send_json(
                {"error": f"Access denied for {user['role_label']}."},
                HTTPStatus.FORBIDDEN,
            )
            return False
        return True

    def _api_path(self) -> str:
        parsed = urlparse(self.path)
        if parsed.path == "/api/index.py":
            qs = parse_qs(parsed.query)
            if "__path" in qs and qs["__path"]:
                return qs["__path"][0]
        return parsed.path

    def do_GET(self) -> None:
        path = self._api_path()
        if not path.startswith("/api/"):
            super().do_GET()
            return

        try:
            with get_conn(self.db_path) as conn:
                if path == "/api/bootstrap":
                    self._handle_bootstrap(conn)
                    return

                user = self._require_auth(conn)
                if not user:
                    return

                if path == "/api/backup":
                    if not is_full_financial(user):
                        self._send_json({"error": "Forbidden."}, HTTPStatus.FORBIDDEN)
                        return
                    self._handle_export_backup(conn)
                    return

                self._send_json({"error": "Not found."}, HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_POST(self) -> None:
        path = self._api_path()
        if not path.startswith("/api/"):
            self._send_json({"error": "Method not allowed."}, HTTPStatus.METHOD_NOT_ALLOWED)
            return
        self._dispatch_write("POST", path)

    def do_PUT(self) -> None:
        path = self._api_path()
        if not path.startswith("/api/"):
            self._send_json({"error": "Method not allowed."}, HTTPStatus.METHOD_NOT_ALLOWED)
            return
        self._dispatch_write("PUT", path)

    def do_DELETE(self) -> None:
        path = self._api_path()
        if not path.startswith("/api/"):
            self._send_json({"error": "Method not allowed."}, HTTPStatus.METHOD_NOT_ALLOWED)
            return
        self._dispatch_write("DELETE", path)

    def _dispatch_write(self, method: str, path: str) -> None:
        try:
            with get_conn(self.db_path) as conn:
                if method == "POST" and path == "/api/auth/login":
                    self._handle_login(conn)
                    return
                if method == "POST" and path == "/api/auth/logout":
                    self._handle_logout(conn)
                    return

                user = self._require_auth(conn)
                if not user:
                    return

                if method == "POST" and path == "/api/auth/change-password":
                    self._handle_change_password(conn, user)
                elif method == "POST" and path == "/api/products":
                    self._handle_create_product(conn, user)
                elif method == "PUT" and path.startswith("/api/products/"):
                    self._handle_update_product(conn, user, path.split("/")[-1])
                elif method == "DELETE" and path.startswith("/api/products/"):
                    self._handle_delete_product(conn, user, path.split("/")[-1])
                elif method == "POST" and path == "/api/sales":
                    self._handle_create_sale(conn, user)
                elif method == "POST" and path.startswith("/api/sales/") and path.endswith("/settle"):
                    sale_id = path.split("/")[-2]
                    self._handle_settle_sale(conn, user, sale_id)
                elif method == "POST" and path == "/api/held-sales":
                    self._handle_create_held(conn, user)
                elif method == "DELETE" and path.startswith("/api/held-sales/"):
                    self._handle_delete_held(conn, user, path.split("/")[-1])
                elif method == "POST" and path == "/api/purchases":
                    self._handle_create_purchase(conn, user)
                elif method == "POST" and path == "/api/snapshots":
                    self._handle_create_snapshot(conn, user)
                elif method == "PUT" and path == "/api/roles/permissions":
                    self._handle_update_permission(conn, user)
                elif method == "POST" and path == "/api/users":
                    self._handle_create_user(conn, user)
                elif method == "PUT" and path.startswith("/api/users/"):
                    self._handle_update_user(conn, user, path.split("/")[-1])
                elif method == "PUT" and path == "/api/settings":
                    self._handle_update_settings(conn, user)
                elif method == "POST" and path == "/api/restore":
                    self._handle_restore(conn, user)
                elif method == "POST" and path == "/api/reset":
                    self._handle_reset(conn, user)
                else:
                    self._send_json({"error": "Not found."}, HTTPStatus.NOT_FOUND)
        except ValueError as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
        except sqlite3.IntegrityError as exc:
            self._send_json({"error": f"Database constraint error: {exc}"}, HTTPStatus.CONFLICT)
        except Exception as exc:
            self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def _handle_bootstrap(self, conn: sqlite3.Connection) -> None:
        settings = get_settings(conn)
        user = get_session_user(conn, self.headers)
        if not user:
            self._send_json({"authenticated": False, "settings": settings, "user": None})
            return

        role_cfg = get_role_config(conn)
        include_fin = is_full_financial(user)

        products = [
            _product_row_to_dict(r)
            for r in conn.execute(
                "SELECT * FROM products WHERE active = 1 ORDER BY name COLLATE NOCASE"
            ).fetchall()
        ]

        sales = []
        if user_can(conn, user, "sales") or user_can(conn, user, "dashboard"):
            sales = [
                _sale_row_to_dict(conn, r, include_fin)
                for r in conn.execute(
                    "SELECT * FROM sales ORDER BY date DESC, created_at DESC"
                ).fetchall()
            ]

        held_rows = []
        if user_can(conn, user, "billing"):
            held_rows = [
                {
                    "id": r["id"],
                    "saved": r["saved_at"],
                    "createdByName": r["created_by_name"],
                    "draft": json.loads(r["draft_json"]),
                }
                for r in conn.execute(
                    "SELECT * FROM held_sales ORDER BY saved_at DESC"
                ).fetchall()
            ]

        purchases = []
        if user_can(conn, user, "purchases") or user_can(conn, user, "purchase") or include_fin:
            purchases = [
                _purchase_row_to_dict(conn, r)
                for r in conn.execute(
                    "SELECT * FROM purchases ORDER BY date DESC, created_at DESC"
                ).fetchall()
            ]

        snapshots = []
        if user_can(conn, user, "snapshots") or user_can(conn, user, "valuation"):
            snapshots = [
                {
                    "id": r["id"],
                    "date": r["date"],
                    "basis": r["basis"],
                    "total": r["total"],
                    "createdByName": r["created_by_name"],
                    "created": r["created_at"][:10],
                    "lines": json.loads(r["lines_json"]),
                }
                for r in conn.execute(
                    "SELECT * FROM snapshots ORDER BY date DESC, created_at DESC"
                ).fetchall()
            ]

        users_list = []
        if is_super(user):
            users_list = [
                {
                    "id": r["id"],
                    "username": r["username"],
                    "fullName": r["full_name"],
                    "role": r["role"],
                    "active": bool(r["active"]),
                    "createdAt": r["created_at"][:10],
                }
                for r in conn.execute(
                    "SELECT id, username, full_name, role, active, created_at FROM users ORDER BY created_at"
                ).fetchall()
            ]

        seq_rows = conn.execute("SELECT name, value FROM sequences").fetchall()
        seq = {r["name"]: r["value"] for r in seq_rows}

        self._send_json(
            {
                "authenticated": True,
                "settings": settings,
                "user": {
                    "id": user["id"],
                    "username": user["username"],
                    "fullName": user["full_name"],
                    "role": user["role"],
                    "roleLabel": user["role_label"],
                },
                "roleConfig": role_cfg,
                "products": products,
                "sales": sales,
                "heldSales": held_rows,
                "purchases": purchases,
                "snapshots": snapshots,
                "users": users_list,
                "seq": seq,
            }
        )

    def _handle_login(self, conn: sqlite3.Connection) -> None:
        data = self._read_json()
        username = str(data.get("username") or "").strip()
        password = str(data.get("password") or "")
        if not username or not password:
            self._send_json({"error": "Enter username and password."}, HTTPStatus.BAD_REQUEST)
            return

        row = conn.execute(
            "SELECT * FROM users WHERE username = ? COLLATE NOCASE", (username,)
        ).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            self._send_json({"error": "Invalid username or password."}, HTTPStatus.UNAUTHORIZED)
            return
        if not row["active"]:
            self._send_json(
                {"error": "This account is disabled. Contact Super Admin."},
                HTTPStatus.FORBIDDEN,
            )
            return

        token = create_session(conn, row["id"])
        max_age = SESSION_TTL_HOURS * 3600
        cookie = f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={max_age}"
        self._send_json(
            {"ok": True},
            HTTPStatus.OK,
            extra_headers=[("Set-Cookie", cookie)],
        )

    def _handle_logout(self, conn: sqlite3.Connection) -> None:
        token = extract_token(self.headers)
        if token:
            delete_session(conn, token)
        cookie = f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"
        self._send_json({"ok": True}, HTTPStatus.OK, extra_headers=[("Set-Cookie", cookie)])

    def _handle_change_password(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        data = self._read_json()
        current_pw = str(data.get("currentPassword") or "")
        new_pw = str(data.get("newPassword") or "")
        if len(new_pw) < 4:
            raise ValueError("New password must be at least 4 characters.")
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
        if not row or not verify_password(current_pw, row["password_hash"]):
            self._send_json({"error": "Current password is incorrect."}, HTTPStatus.BAD_REQUEST)
            return
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(new_pw), user["id"]),
        )
        self._send_json({"ok": True})

    def _handle_create_product(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not self._require_feature(conn, user, "products"):
            return
        data = self._read_json()
        name = str(data.get("name") or "").strip()
        category = str(data.get("category") or "").strip()
        unit = str(data.get("unit") or "").strip()
        if not name or not category or not unit:
            raise ValueError("Product name, category, and unit are required.")

        sku = str(data.get("sku") or "").strip()
        if not sku:
            idx = 1
            while True:
                candidate = f"P{idx:03d}"
                exists = conn.execute(
                    "SELECT 1 FROM products WHERE sku = ? COLLATE NOCASE", (candidate,)
                ).fetchone()
                if not exists:
                    sku = candidate
                    break
                idx += 1

        barcode = str(data.get("barcode") or "").strip()
        cost = round2(max(0.0, float(data.get("cost") or 0)))
        price = round2(max(0.0, float(data.get("price") or 0)))
        stock = round3(max(0.0, float(data.get("stock") or 0)))
        alert = round3(max(0.0, float(data.get("alert") if data.get("alert") is not None else 5)))
        pid = uid()
        now = utc_now()

        conn.execute(
            """
            INSERT INTO products (id, sku, barcode, name, category, unit, cost, price, stock, alert, active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (pid, sku, barcode, name, category, unit, cost, price, stock, alert, now, now),
        )
        row = conn.execute("SELECT * FROM products WHERE id = ?", (pid,)).fetchone()
        self._send_json({"product": _product_row_to_dict(row)}, HTTPStatus.CREATED)

    def _handle_update_product(
        self, conn: sqlite3.Connection, user: dict[str, Any], prod_id: str
    ) -> None:
        if not self._require_feature(conn, user, "products"):
            return
        existing = conn.execute(
            "SELECT * FROM products WHERE id = ? AND active = 1", (prod_id,)
        ).fetchone()
        if not existing:
            self._send_json({"error": "Product not found."}, HTTPStatus.NOT_FOUND)
            return

        data = self._read_json()
        name = str(data.get("name") or "").strip()
        category = str(data.get("category") or "").strip()
        unit = str(data.get("unit") or "").strip()
        sku = str(data.get("sku") or "").strip() or existing["sku"]
        barcode = str(data.get("barcode") or "").strip()
        if not name or not category or not unit:
            raise ValueError("Product name, category, and unit are required.")

        cost = round2(max(0.0, float(data.get("cost") or 0)))
        price = round2(max(0.0, float(data.get("price") or 0)))
        stock = round3(max(0.0, float(data.get("stock") or 0)))
        alert = round3(max(0.0, float(data.get("alert") if data.get("alert") is not None else 5)))

        conn.execute(
            """
            UPDATE products
            SET sku = ?, barcode = ?, name = ?, category = ?, unit = ?, cost = ?, price = ?, stock = ?, alert = ?, updated_at = ?
            WHERE id = ?
            """,
            (sku, barcode, name, category, unit, cost, price, stock, alert, utc_now(), prod_id),
        )
        row = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
        self._send_json({"product": _product_row_to_dict(row)})

    def _handle_delete_product(
        self, conn: sqlite3.Connection, user: dict[str, Any], prod_id: str
    ) -> None:
        if not self._require_feature(conn, user, "products"):
            return
        conn.execute(
            "UPDATE products SET active = 0, updated_at = ? WHERE id = ?",
            (utc_now(), prod_id),
        )
        self._send_json({"ok": True})

    def _handle_create_sale(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not self._require_feature(conn, user, "billing"):
            return
        data = self._read_json()
        lines = data.get("lines") or []
        date_str = str(data.get("date") or "").strip()
        customer = str(data.get("customer") or "").strip() or "Walk-in customer"
        payment = str(data.get("payment") or "Cash").strip()
        discount_mode = "percent" if data.get("discountMode") == "percent" else "fixed"
        bill_discount_input = max(0.0, float(data.get("discount") or 0))
        tendered = data.get("tendered")
        notes = str(data.get("notes") or "").strip()

        if not date_str or not lines:
            raise ValueError("Bill date and at least one product are required.")
        if payment == "Credit" and customer == "Walk-in customer":
            raise ValueError("Enter the customer name for a credit (due) sale.")

        computed_lines: list[dict[str, Any]] = []
        subtotal = 0.0
        item_discount_total = 0.0

        for line in lines:
            pid = str(line.get("id") or "")
            qty = round3(float(line.get("qty") or 0))
            unit_price = round2(float(line.get("price") or 0))
            item_disc_mode = "percent" if line.get("itemDiscountMode") == "percent" else "fixed"
            item_disc_val = max(0.0, float(line.get("itemDiscountValue") or 0))

            if qty <= 0 or unit_price < 0:
                raise ValueError("Invalid quantity or unit price.")

            prod = conn.execute(
                "SELECT * FROM products WHERE id = ? AND active = 1", (pid,)
            ).fetchone()
            if not prod:
                raise ValueError("One or more products no longer exist.")
            if qty > prod["stock"]:
                raise ValueError(f"Insufficient stock for {prod['name']} (available: {prod['stock']}).")

            line_gross = round2(qty * unit_price)
            if item_disc_mode == "percent":
                line_disc = round2(min(line_gross, line_gross * min(100.0, item_disc_val) / 100.0))
            else:
                line_disc = round2(min(line_gross, qty * min(unit_price, item_disc_val)))
            line_net = round2(line_gross - line_disc)

            subtotal = round2(subtotal + line_gross)
            item_discount_total = round2(item_discount_total + line_disc)
            computed_lines.append(
                {
                    "product_id": prod["id"],
                    "sku": prod["sku"],
                    "name": prod["name"],
                    "unit": prod["unit"],
                    "qty": qty,
                    "price": unit_price,
                    "cost": prod["cost"],
                    "item_discount_mode": item_disc_mode,
                    "item_discount_value": round2(item_disc_val),
                    "discount_amount": line_disc,
                    "net_amount": line_net,
                }
            )

        after_item_disc = round2(subtotal - item_discount_total)
        if discount_mode == "percent":
            bill_discount = round2(after_item_disc * min(100.0, bill_discount_input) / 100.0)
        else:
            bill_discount = round2(min(after_item_disc, bill_discount_input))

        total_discount = round2(item_discount_total + bill_discount)
        total = max(0.0, round2(subtotal - total_discount))

        tendered_val = round2(float(tendered)) if tendered is not None and tendered != "" else None
        change_val = (
            round2(max(0.0, tendered_val - total)) if tendered_val is not None else None
        )

        settings = get_settings(conn)
        prefix = settings.get("invoice_prefix", "INV-")
        seq_no = next_sequence(conn, "sale")
        invoice_no = f"{prefix}{seq_no:05d}"
        sale_id = uid()
        status = "Due" if payment == "Credit" else "Paid"
        now = utc_now()
        paid_at = None if status == "Due" else now

        conn.execute(
            """
            INSERT INTO sales (
                id, invoice_no, date, customer, payment, status, paid_at,
                created_by_user_id, created_by_name, created_by_role,
                subtotal, item_discount, bill_discount, discount, total,
                tendered, change_amount, notes, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sale_id,
                invoice_no,
                date_str,
                customer,
                payment,
                status,
                paid_at,
                user["id"],
                user["full_name"],
                user["role_label"],
                subtotal,
                item_discount_total,
                bill_discount,
                total_discount,
                total,
                tendered_val,
                change_val,
                notes,
                now,
            ),
        )

        for cl in computed_lines:
            conn.execute(
                """
                INSERT INTO sale_lines (
                    id, sale_id, product_id, sku, name, unit, qty, price, cost,
                    item_discount_mode, item_discount_value, discount_amount, net_amount
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uid(),
                    sale_id,
                    cl["product_id"],
                    cl["sku"],
                    cl["name"],
                    cl["unit"],
                    cl["qty"],
                    cl["price"],
                    cl["cost"],
                    cl["item_discount_mode"],
                    cl["item_discount_value"],
                    cl["discount_amount"],
                    cl["net_amount"],
                ),
            )
            conn.execute(
                "UPDATE products SET stock = ROUND(stock - ?, 3), updated_at = ? WHERE id = ?",
                (cl["qty"], now, cl["product_id"]),
            )

        sale_row = conn.execute("SELECT * FROM sales WHERE id = ?", (sale_id,)).fetchone()
        # Always return full receipt for the invoice just completed by the user
        self._send_json(
            {"sale": _sale_row_to_dict(conn, sale_row, include_financials=True)},
            HTTPStatus.CREATED,
        )

    def _handle_settle_sale(
        self, conn: sqlite3.Connection, user: dict[str, Any], sale_id: str
    ) -> None:
        if not is_full_financial(user):
            self._send_json({"error": "Only owner roles can settle credit invoices."}, HTTPStatus.FORBIDDEN)
            return
        data = self._read_json()
        method = str(data.get("payment") or "Cash").strip()
        row = conn.execute("SELECT * FROM sales WHERE id = ?", (sale_id,)).fetchone()
        if not row:
            self._send_json({"error": "Invoice not found."}, HTTPStatus.NOT_FOUND)
            return
        conn.execute(
            "UPDATE sales SET status = 'Paid', payment = ?, paid_at = ? WHERE id = ?",
            (method, utc_now(), sale_id),
        )
        updated = conn.execute("SELECT * FROM sales WHERE id = ?", (sale_id,)).fetchone()
        self._send_json({"sale": _sale_row_to_dict(conn, updated, True)})

    def _handle_create_held(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not self._require_feature(conn, user, "billing"):
            return
        data = self._read_json()
        draft = data.get("draft")
        if not isinstance(draft, dict) or not draft.get("lines"):
            raise ValueError("Cannot hold an empty bill.")
        hid = uid()
        now = utc_now()
        conn.execute(
            "INSERT INTO held_sales (id, saved_at, created_by_name, draft_json) VALUES (?, ?, ?, ?)",
            (hid, now, user["full_name"], json.dumps(draft)),
        )
        self._send_json({"id": hid, "saved": now}, HTTPStatus.CREATED)

    def _handle_delete_held(
        self, conn: sqlite3.Connection, user: dict[str, Any], held_id: str
    ) -> None:
        if not self._require_feature(conn, user, "billing"):
            return
        conn.execute("DELETE FROM held_sales WHERE id = ?", (held_id,))
        self._send_json({"ok": True})

    def _handle_create_purchase(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not self._require_feature(conn, user, "purchase"):
            return
        data = self._read_json()
        supplier = str(data.get("supplier") or "").strip()
        reference = str(data.get("reference") or "").strip()
        date_str = str(data.get("date") or "").strip()
        payment = str(data.get("payment") or "Cash").strip()
        lines = data.get("lines") or []
        if not supplier or not date_str or not lines:
            raise ValueError("Supplier name, date, and purchase items are required.")

        computed: list[dict[str, Any]] = []
        total = 0.0
        for line in lines:
            pid = str(line.get("id") or "")
            qty = round3(float(line.get("qty") or 0))
            cost = round2(float(line.get("cost") or 0))
            price = round2(float(line.get("price") or 0))
            if qty <= 0 or cost < 0 or price < 0:
                raise ValueError("Invalid purchase quantity or price.")
            prod = conn.execute(
                "SELECT * FROM products WHERE id = ? AND active = 1", (pid,)
            ).fetchone()
            if not prod:
                raise ValueError("One or more products not found.")
            total = round2(total + qty * cost)
            computed.append(
                {
                    "product": prod,
                    "qty": qty,
                    "cost": cost,
                    "price": price,
                }
            )

        settings = get_settings(conn)
        prefix = settings.get("purchase_prefix", "PUR-")
        bill_no = f"{prefix}{next_sequence(conn, 'purchase'):05d}"
        pur_id = uid()
        now = utc_now()

        conn.execute(
            """
            INSERT INTO purchases (id, bill_no, date, supplier, reference, payment, total, created_by_name, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (pur_id, bill_no, date_str, supplier, reference, payment, total, user["full_name"], now),
        )

        for item in computed:
            prod = item["product"]
            qty = item["qty"]
            cost = item["cost"]
            price = item["price"]
            conn.execute(
                """
                INSERT INTO purchase_lines (id, purchase_id, product_id, sku, name, unit, qty, cost, price)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (uid(), pur_id, prod["id"], prod["sku"], prod["name"], prod["unit"], qty, cost, price),
            )
            new_stock = round3(prod["stock"] + qty)
            new_cost = round2((prod["stock"] * prod["cost"] + qty * cost) / new_stock) if new_stock > 0 else cost
            conn.execute(
                "UPDATE products SET stock = ?, cost = ?, price = ?, updated_at = ? WHERE id = ?",
                (new_stock, new_cost, price, now, prod["id"]),
            )

        row = conn.execute("SELECT * FROM purchases WHERE id = ?", (pur_id,)).fetchone()
        self._send_json({"purchase": _purchase_row_to_dict(conn, row)}, HTTPStatus.CREATED)

    def _handle_create_snapshot(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not self._require_feature(conn, user, "valuation"):
            return
        data = self._read_json()
        date_str = str(data.get("date") or "").strip()
        basis = "cost" if data.get("basis") == "cost" else "price"
        counts = data.get("items") or {}
        if not date_str:
            raise ValueError("Count date is required.")

        products = conn.execute(
            "SELECT * FROM products WHERE active = 1 ORDER BY name COLLATE NOCASE"
        ).fetchall()
        if not products:
            raise ValueError("No products to value.")

        lines = []
        total = 0.0
        for p in products:
            counted = round3(max(0.0, float(counts.get(p["id"], p["stock"]))))
            unit_val = float(p[basis])
            amt = round2(counted * unit_val)
            total = round2(total + amt)
            lines.append(
                {
                    "sku": p["sku"],
                    "name": p["name"],
                    "category": p["category"],
                    "unit": p["unit"],
                    "system": p["stock"],
                    "count": counted,
                    "value": unit_val,
                    "amount": amt,
                }
            )

        sid = uid()
        conn.execute(
            """
            INSERT INTO snapshots (id, date, basis, total, created_by_name, created_at, lines_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (sid, date_str, basis, total, user["full_name"], utc_now(), json.dumps(lines)),
        )
        self._send_json({"id": sid}, HTTPStatus.CREATED)

    def _handle_update_permission(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can change permissions."}, HTTPStatus.FORBIDDEN)
            return
        data = self._read_json()
        role = str(data.get("role") or "")
        feature = str(data.get("feature") or "")
        enabled = bool(data.get("enabled"))
        if (
            role not in ROLE_PERMISSIONS
            or not ROLE_PERMISSIONS[role].get(feature)
            or feature in PROTECTED_PAGES.get(role, [])
            or role == "super"
        ):
            raise ValueError("Cannot modify this permission.")
        conn.execute(
            "INSERT OR REPLACE INTO role_config (role, feature, enabled) VALUES (?, ?, ?)",
            (role, feature, 1 if enabled else 0),
        )
        self._send_json({"ok": True})

    def _handle_create_user(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can manage users."}, HTTPStatus.FORBIDDEN)
            return
        data = self._read_json()
        username = str(data.get("username") or "").strip()
        full_name = str(data.get("fullName") or "").strip()
        role = str(data.get("role") or "cashier")
        password = str(data.get("password") or "")
        if not username or not full_name or role not in ROLE_NAMES or len(password) < 4:
            raise ValueError("Username, full name, valid role, and password (min 4 chars) required.")
        new_id = uid()
        conn.execute(
            """
            INSERT INTO users (id, username, full_name, role, password_hash, active, created_at)
            VALUES (?, ?, ?, ?, ?, 1, ?)
            """,
            (new_id, username, full_name, role, hash_password(password), utc_now()),
        )
        self._send_json({"id": new_id}, HTTPStatus.CREATED)

    def _handle_update_user(
        self, conn: sqlite3.Connection, user: dict[str, Any], target_id: str
    ) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can manage users."}, HTTPStatus.FORBIDDEN)
            return
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (target_id,)).fetchone()
        if not existing:
            self._send_json({"error": "User not found."}, HTTPStatus.NOT_FOUND)
            return
        data = self._read_json()
        full_name = str(data.get("fullName") or existing["full_name"]).strip()
        role = str(data.get("role") or existing["role"])
        active = bool(data.get("active")) if "active" in data else bool(existing["active"])
        if role not in ROLE_NAMES:
            raise ValueError("Invalid role.")
        if target_id == user["id"] and (not active or role != "super"):
            raise ValueError("You cannot disable or demote your own Super Admin account.")

        conn.execute(
            "UPDATE users SET full_name = ?, role = ?, active = ? WHERE id = ?",
            (full_name, role, 1 if active else 0, target_id),
        )
        new_pw = str(data.get("password") or "")
        if new_pw:
            if len(new_pw) < 4:
                raise ValueError("Password must be at least 4 characters.")
            conn.execute(
                "UPDATE users SET password_hash = ? WHERE id = ?",
                (hash_password(new_pw), target_id),
            )
        if not active:
            conn.execute("DELETE FROM sessions WHERE user_id = ?", (target_id,))
        self._send_json({"ok": True})

    def _handle_update_settings(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can update store settings."}, HTTPStatus.FORBIDDEN)
            return
        data = self._read_json()
        allowed = set(DEFAULT_STORE_SETTINGS.keys())
        for k, v in data.items():
            if k in allowed:
                conn.execute(
                    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
                    (k, str(v or "").strip()),
                )
        self._send_json({"settings": get_settings(conn)})

    def _handle_export_backup(self, conn: sqlite3.Connection) -> None:
        products = [
            _product_row_to_dict(r)
            for r in conn.execute("SELECT * FROM products WHERE active = 1").fetchall()
        ]
        sales = [
            _sale_row_to_dict(conn, r, True)
            for r in conn.execute("SELECT * FROM sales ORDER BY date DESC, created_at DESC").fetchall()
        ]
        purchases = [
            _purchase_row_to_dict(conn, r)
            for r in conn.execute("SELECT * FROM purchases ORDER BY date DESC, created_at DESC").fetchall()
        ]
        snapshots = [
            {
                "id": r["id"],
                "date": r["date"],
                "basis": r["basis"],
                "total": r["total"],
                "createdByName": r["created_by_name"],
                "created": r["created_at"][:10],
                "lines": json.loads(r["lines_json"]),
            }
            for r in conn.execute("SELECT * FROM snapshots ORDER BY date DESC").fetchall()
        ]
        seq = {r["name"]: r["value"] for r in conn.execute("SELECT name, value FROM sequences").fetchall()}
        self._send_json(
            {
                "app": "New Lanka Hardware",
                "exportedAt": utc_now(),
                "settings": get_settings(conn),
                "roleConfig": get_role_config(conn),
                "seq": seq,
                "products": products,
                "sales": sales,
                "purchases": purchases,
                "snapshots": snapshots,
            }
        )

    def _handle_restore(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can restore backups."}, HTTPStatus.FORBIDDEN)
            return
        data = self._read_json()
        if not isinstance(data.get("products"), list) or not isinstance(data.get("sales"), list):
            raise ValueError("Invalid New Lanka Hardware backup file.")

        conn.execute("DELETE FROM sale_lines")
        conn.execute("DELETE FROM sales")
        conn.execute("DELETE FROM purchase_lines")
        conn.execute("DELETE FROM purchases")
        conn.execute("DELETE FROM held_sales")
        conn.execute("DELETE FROM snapshots")
        conn.execute("DELETE FROM products")

        now = utc_now()
        for p in data["products"]:
            conn.execute(
                """
                INSERT INTO products (id, sku, barcode, name, category, unit, cost, price, stock, alert, active, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    p["id"],
                    p["sku"],
                    p.get("barcode", ""),
                    p["name"],
                    p["category"],
                    p["unit"],
                    float(p["cost"]),
                    float(p["price"]),
                    float(p["stock"]),
                    float(p["alert"]),
                    now,
                    now,
                ),
            )

        for s in data["sales"]:
            conn.execute(
                """
                INSERT INTO sales (
                    id, invoice_no, date, customer, payment, status, paid_at,
                    created_by_user_id, created_by_name, created_by_role,
                    subtotal, item_discount, bill_discount, discount, total,
                    tendered, change_amount, notes, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    s["id"],
                    s["no"],
                    s["date"],
                    s["customer"],
                    s["payment"],
                    s.get("status", "Paid"),
                    s.get("paidAt"),
                    None,
                    s.get("createdByName", "Imported"),
                    s.get("createdByRole", "Super Admin"),
                    float(s["subtotal"]),
                    float(s.get("itemDiscount", 0)),
                    float(s.get("billDiscount", 0)),
                    float(s.get("discount", 0)),
                    float(s["total"]),
                    s.get("tendered"),
                    s.get("changeAmount"),
                    s.get("notes", ""),
                    now,
                ),
            )
            for l in s.get("lines", []):
                conn.execute(
                    """
                    INSERT INTO sale_lines (
                        id, sale_id, product_id, sku, name, unit, qty, price, cost,
                        item_discount_mode, item_discount_value, discount_amount, net_amount
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
                    """,
                    (
                        uid(),
                        s["id"],
                        l["id"],
                        l["sku"],
                        l["name"],
                        l["unit"],
                        float(l["qty"]),
                        float(l["price"]),
                        l.get("itemDiscountMode", "fixed"),
                        float(l.get("itemDiscountValue", 0)),
                        float(l.get("discountAmount", 0)),
                        float(l.get("netAmount", l["qty"] * l["price"])),
                    ),
                )

        for pur in data.get("purchases", []):
            conn.execute(
                """
                INSERT INTO purchases (id, bill_no, date, supplier, reference, payment, total, created_by_name, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pur["id"],
                    pur["no"],
                    pur["date"],
                    pur["supplier"],
                    pur.get("reference", ""),
                    pur["payment"],
                    float(pur["total"]),
                    pur.get("createdByName", "Imported"),
                    now,
                ),
            )
            for l in pur.get("lines", []):
                conn.execute(
                    """
                    INSERT INTO purchase_lines (id, purchase_id, product_id, sku, name, unit, qty, cost, price)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (uid(), pur["id"], l["id"], l["sku"], l["name"], l["unit"], float(l["qty"]), float(l["cost"]), float(l["price"])),
                )

        for snap in data.get("snapshots", []):
            conn.execute(
                """
                INSERT INTO snapshots (id, date, basis, total, created_by_name, created_at, lines_json)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    snap["id"],
                    snap["date"],
                    snap["basis"],
                    float(snap["total"]),
                    snap.get("createdByName", "Imported"),
                    now,
                    json.dumps(snap.get("lines", [])),
                ),
            )

        seq = data.get("seq") or {}
        conn.execute("INSERT OR REPLACE INTO sequences (name, value) VALUES ('sale', ?)", (int(seq.get("sale", 1)),))
        conn.execute("INSERT OR REPLACE INTO sequences (name, value) VALUES ('purchase', ?)", (int(seq.get("purchase", 1)),))
        self._send_json({"ok": True})

    def _handle_reset(self, conn: sqlite3.Connection, user: dict[str, Any]) -> None:
        if not is_super(user):
            self._send_json({"error": "Only Super Admin can reset data."}, HTTPStatus.FORBIDDEN)
            return
        conn.execute("DELETE FROM sale_lines")
        conn.execute("DELETE FROM sales")
        conn.execute("DELETE FROM purchase_lines")
        conn.execute("DELETE FROM purchases")
        conn.execute("DELETE FROM held_sales")
        conn.execute("DELETE FROM snapshots")
        conn.execute("DELETE FROM products")
        conn.execute("INSERT OR REPLACE INTO sequences (name, value) VALUES ('sale', 1)")
        conn.execute("INSERT OR REPLACE INTO sequences (name, value) VALUES ('purchase', 1)")
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES ('_seeded_products', '1')")
        self._send_json({"ok": True})
