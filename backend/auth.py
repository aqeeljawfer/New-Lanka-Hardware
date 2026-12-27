"""Authentication and session helpers using Python standard library."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from typing import Any

from .db import ROLE_NAMES, role_can, utc_now

SESSION_COOKIE = "nlh_session"
SESSION_TTL_HOURS = 24


def hash_password(password: str, salt: str | None = None) -> str:
    salt_hex = salt or secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), 120_000)
    return f"pbkdf2_sha256$120000${salt_hex}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iters_s, salt_hex, expected_hex = stored_hash.split("$", 3)
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iters_s)
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def create_session(conn: sqlite3.Connection, user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=SESSION_TTL_HOURS)
    conn.execute(
        "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token, user_id, now.isoformat(), expires.isoformat()),
    )
    return token


def delete_session(conn: sqlite3.Connection, token: str) -> None:
    if token:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def extract_token(headers: Any) -> str | None:
    cookie_header = headers.get("Cookie")
    if not cookie_header:
        return None
    cookie = SimpleCookie()
    try:
        cookie.load(cookie_header)
    except Exception:
        return None
    morsel = cookie.get(SESSION_COOKIE)
    return morsel.value if morsel else None


def get_session_user(conn: sqlite3.Connection, headers: Any) -> dict[str, Any] | None:
    token = extract_token(headers)
    if not token:
        return None
    row = conn.execute(
        """
        SELECT u.id, u.username, u.full_name, u.role, u.active, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ?
        """,
        (token,),
    ).fetchone()
    if not row:
        return None
    if not row["active"]:
        delete_session(conn, token)
        return None
    try:
        expires_at = datetime.fromisoformat(row["expires_at"])
        if expires_at < datetime.now(timezone.utc):
            delete_session(conn, token)
            return None
    except Exception:
        return None

    role = row["role"]
    if role not in ROLE_NAMES:
        return None

    return {
        "id": row["id"],
        "username": row["username"],
        "full_name": row["full_name"],
        "role": role,
        "role_label": ROLE_NAMES[role],
        "token": token,
    }


def is_full_financial(user: dict[str, Any]) -> bool:
    return user["role"] in ("real", "super")


def is_super(user: dict[str, Any]) -> bool:
    return user["role"] == "super"


def user_can(conn: sqlite3.Connection, user: dict[str, Any], feature: str) -> bool:
    return role_can(conn, user["role"], feature)
