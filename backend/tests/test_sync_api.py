from __future__ import annotations

import io
import json
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from app.api import deps
from app.main import create_app
from app.repositories.image_storage import LocalObjectImageStorage
from app.repositories.report_repository import LocalJsonReportRepository
from app.schemas.report import CloudPrediction


class FakeCloudInference:
    def predict(self, image_bytes: bytes) -> CloudPrediction:
        assert len(image_bytes) > 0
        return CloudPrediction(
            class_id="Tomato_Early_blight",
            crop="Tomato",
            disease="Early Blight",
            confidence=84.5,
            top1_prob=0.845,
            margin=0.45,
            is_uncertain=False,
            model_version="mobilenet_v3_small_cloud",
            trained_checkpoint=False,
        )


def _make_jpeg_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (224, 224), color=(60, 140, 60)).save(buf, format="JPEG")
    return buf.getvalue()


def _build_test_client(tmp_path: Path) -> TestClient:
    app = create_app()
    repo = LocalJsonReportRepository(tmp_path / "reports.json")
    storage = LocalObjectImageStorage(tmp_path / "storage")
    cloud = FakeCloudInference()

    from app.services.sync_service import SyncService

    app.dependency_overrides[deps.get_report_repository] = lambda: repo
    app.dependency_overrides[deps.get_sync_service] = lambda: SyncService(
        repository=repo,
        image_storage=storage,
        cloud_inference=cloud,  # type: ignore[arg-type]
    )
    return TestClient(app)


def test_health_and_auth_rbac(tmp_path: Path) -> None:
    client = _build_test_client(tmp_path)
    assert client.get("/api/v1/health").json()["status"] == "ok"

    # Unauthenticated list is rejected
    assert client.get("/api/v1/reports").status_code == 401

    farmer_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-1", "role": "farmer"},
    ).json()["access_token"]
    officer_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "officer-1", "role": "officer"},
    ).json()["access_token"]

    assert client.get(
        "/api/v1/reports",
        headers={"Authorization": f"Bearer {farmer_token}"},
    ).status_code == 200
    assert client.get(
        "/api/v1/reports",
        headers={"Authorization": f"Bearer {officer_token}"},
    ).status_code == 200


def test_idempotent_sync_and_upload_validation(tmp_path: Path) -> None:
    client = _build_test_client(tmp_path)
    token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-42", "role": "farmer"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    mobile_payload = json.dumps(
        {
            "class_id": "Tomato_Early_blight",
            "crop": "Tomato",
            "disease": "Early Blight",
            "confidence": 91.0,
            "is_uncertain": False,
        }
    )

    # Reject non-image upload
    bad = client.post(
        "/api/v1/reports/sync",
        headers=headers,
        data={
            "client_report_id": "CG-100001",
            "idempotency_key": "idem-bad",
            "created_at": "2026-12-18T05:00:00Z",
            "mobile_prediction_json": mobile_payload,
        },
        files={"image": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad.status_code == 400

    img_bytes = _make_jpeg_bytes()
    first = client.post(
        "/api/v1/reports/sync",
        headers=headers,
        data={
            "client_report_id": "CG-100001",
            "idempotency_key": "idem-key-1",
            "created_at": "2026-12-18T05:00:00Z",
            "mobile_prediction_json": mobile_payload,
            "latitude": "18.5204",
            "longitude": "73.8567",
        },
        files={"image": ("leaf.jpg", img_bytes, "image/jpeg")},
    )
    assert first.status_code == 200
    body1 = first.json()
    assert body1["duplicate"] is False
    assert body1["report"]["latitude"] == 18.5204
    assert body1["report"]["longitude"] == 73.8567
    assert body1["report"]["hybrid_comparison"]["agreement_status"] == "agreed"

    # Re-sending same idempotency_key returns duplicate=True and same server_report_id
    second = client.post(
        "/api/v1/reports/sync",
        headers=headers,
        data={
            "client_report_id": "CG-100001",
            "idempotency_key": "idem-key-1",
            "created_at": "2026-12-18T05:00:00Z",
            "mobile_prediction_json": mobile_payload,
        },
        files={"image": ("leaf.jpg", img_bytes, "image/jpeg")},
    )
    assert second.status_code == 200
    body2 = second.json()
    assert body2["duplicate"] is True
    assert body2["report"]["server_report_id"] == body1["report"]["server_report_id"]
