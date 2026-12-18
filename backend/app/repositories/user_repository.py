from __future__ import annotations

import hashlib
import hmac
import json
import os
import threading
from pathlib import Path

from fastapi import HTTPException, status

from app.core.security import UserRole


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt_bytes = salt or os.urandom(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt_bytes, n=16384, r=8, p=1)
    return f"{salt_bytes.hex()}:{derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, key_hex = stored_hash.split(":", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(key_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


class LocalJsonUserRepository:
    def __init__(self, users_file: Path) -> None:
        self.users_file = users_file
        self._lock = threading.Lock()

    def _read_all(self) -> dict[str, dict]:
        if not self.users_file.exists():
            return {}
        raw = self.users_file.read_text(encoding="utf-8")
        if not raw.strip():
            return {}
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}

    def _write_all(self, users: dict[str, dict]) -> None:
        self.users_file.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.users_file.with_suffix(".tmp")
        tmp.write_text(json.dumps(users, indent=2), encoding="utf-8")
        tmp.replace(self.users_file)

    def register(self, user_id: str, password: str, role: UserRole) -> UserRole:
        with self._lock:
            users = self._read_all()
            if user_id in users:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="User already exists.",
                )
            users[user_id] = {
                "user_id": user_id,
                "role": role.value,
                "password_hash": hash_password(password),
            }
            self._write_all(users)
        return role

    def authenticate(self, user_id: str, password: str) -> UserRole:
        with self._lock:
            users = self._read_all()
            record = users.get(user_id)
        if not record or not verify_password(password, str(record.get("password_hash", ""))):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid credentials.",
            )
        return UserRole(record["role"])
