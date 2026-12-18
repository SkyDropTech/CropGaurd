from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from app.api import deps
from app.core.classes import get_disease_label_for_class_id, is_valid_class_id, load_class_registry
from app.main import create_app
from app.repositories.image_storage import LocalObjectImageStorage
from app.repositories.report_repository import LocalJsonReportRepository
from app.schemas.report import CloudPrediction


class FakeCloudInference:
    def predict(self, image_bytes: bytes) -> CloudPrediction:
        return CloudPrediction(
            class_id="Tomato_Early_blight",
            crop="Tomato",
            disease="Early Blight",
            confidence=85.0,
            top1_prob=0.85,
            margin=0.45,
            is_uncertain=False,
            model_version="mobilenet_v3_small_cloud",
            trained_checkpoint=False,
        )


def test_every_plantvillage_class_id_maps_to_disease_label() -> None:
    registry = load_class_registry()
    assert len(registry) == 21
    for class_id, entry in registry.items():
        assert is_valid_class_id(class_id) is True
        assert get_disease_label_for_class_id(class_id) == entry["diseaseEn"]

    assert is_valid_class_id("unknown") is True
    assert get_disease_label_for_class_id("unknown") == "Uncertain / Unknown condition"
    assert is_valid_class_id("Early Blight") is False
    assert is_valid_class_id("") is False


def test_invalid_and_missing_class_id_rejected_with_422(tmp_path: Path) -> None:
    app = create_app()
    repo = LocalJsonReportRepository(tmp_path / "reports.json")
    storage = LocalObjectImageStorage(tmp_path / "storage")
    from app.services.sync_service import SyncService

    app.dependency_overrides[deps.get_report_repository] = lambda: repo
    app.dependency_overrides[deps.get_sync_service] = lambda: SyncService(
        repository=repo,
        image_storage=storage,
        cloud_inference=FakeCloudInference(),  # type: ignore[arg-type]
    )
    client = TestClient(app)
    token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-1", "role": "farmer"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    for bad_class_id in ("Early Blight", "not_a_real_class", ""):
        res = client.post(
            "/api/v1/reports/sync",
            headers=headers,
            data={
                "client_report_id": "CG-200001",
                "idempotency_key": f"idem-{bad_class_id or 'empty'}",
                "created_at": "2026-12-18T05:00:00Z",
                "mobile_prediction_json": json.dumps(
                    {
                        "class_id": bad_class_id,
                        "crop": "Tomato",
                        "disease": "Early Blight",
                        "confidence": 91.0,
                    }
                ),
            },
            files={"image": ("leaf.jpg", b"fake-jpeg-bytes", "image/jpeg")},
        )
        assert res.status_code == 422
