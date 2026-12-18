from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.api import deps
from app.main import create_app
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository


def _client(tmp_path: Path) -> TestClient:
    app = create_app()
    repo = LocalJsonFieldCaseRepository(tmp_path / "field_cases.json")
    app.dependency_overrides[deps.get_field_case_repository] = lambda: repo
    return TestClient(app)


def test_unverified_field_case_is_never_training_eligible_until_expert_verifies(
    tmp_path: Path,
) -> None:
    client = _client(tmp_path)

    farmer_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-1", "role": "farmer"},
    ).json()["access_token"]
    officer_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "officer-1", "role": "officer"},
    ).json()["access_token"]
    expert_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "expert-1", "role": "expert"},
    ).json()["access_token"]

    created = client.post(
        "/api/v1/field-cases",
        headers={"Authorization": f"Bearer {farmer_token}"},
        json={
            "crop_id": "soybean",
            "district": "Pune",
            "notes": "Rust-like pustules on lower leaves",
        },
    )
    assert created.status_code == 200
    case = created.json()
    assert case["case_id"].startswith("CASE-")
    assert case["verification_status"] == "pending_expert_review"
    assert case["eligible_for_training"] is False
    assert case["advisory_approved"] is False

    # Farmers and officers cannot verify field cases for training
    for token in (farmer_token, officer_token):
        forbidden = client.post(
            f"/api/v1/field-cases/{case['case_id']}/verify",
            headers={"Authorization": f"Bearer {token}"},
            json={"verified_crop": "Soybean", "verified_disease": "Soybean Rust"},
        )
        assert forbidden.status_code == 403

    # Only expert/admin can verify
    verified = client.post(
        f"/api/v1/field-cases/{case['case_id']}/verify",
        headers={"Authorization": f"Bearer {expert_token}"},
        json={
            "verified_crop": "Soybean",
            "verified_disease": "Soybean Rust",
            "advisory_approved": True,
            "reviewer_notes": "Confirmed rust spores",
        },
    )
    assert verified.status_code == 200
    body = verified.json()
    assert body["verification_status"] == "expert_verified"
    assert body["eligible_for_training"] is True
    assert body["verified_by"] == "expert-1"

    # Farmer can retrieve their own verified case via /field-cases/my
    my_cases = client.get(
        "/api/v1/field-cases/my",
        headers={"Authorization": f"Bearer {farmer_token}"},
    )
    assert my_cases.status_code == 200
    mine = my_cases.json()
    assert len(mine) == 1
    assert mine[0]["case_id"] == case["case_id"]
    assert mine[0]["verified_disease"] == "Soybean Rust"
