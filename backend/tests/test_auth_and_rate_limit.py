from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.api import deps
from app.main import create_app
from app.repositories.user_repository import LocalJsonUserRepository


def _client(tmp_path: Path) -> TestClient:
    app = create_app()
    users = LocalJsonUserRepository(tmp_path / "users.json")
    app.dependency_overrides[deps.get_user_repository] = lambda: users
    return TestClient(app)


def test_register_and_login_with_scrypt_password_hashing(tmp_path: Path) -> None:
    client = _client(tmp_path)

    reg = client.post(
        "/api/v1/auth/register",
        json={"user_id": "farmer-kisan", "password": "strong-password-123", "role": "farmer"},
    )
    assert reg.status_code == 200
    assert reg.json()["role"] == "farmer"
    assert reg.json()["access_token"]

    # Duplicate registration rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"user_id": "farmer-kisan", "password": "strong-password-123", "role": "farmer"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = client.post(
        "/api/v1/auth/login",
        json={"user_id": "farmer-kisan", "password": "wrong-password"},
    )
    assert bad.status_code == 401

    # Valid login succeeds
    ok = client.post(
        "/api/v1/auth/login",
        json={"user_id": "farmer-kisan", "password": "strong-password-123"},
    )
    assert ok.status_code == 200
    assert ok.json()["access_token"]
