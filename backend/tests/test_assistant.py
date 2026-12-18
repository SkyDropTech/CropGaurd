from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.api import deps
from app.main import create_app
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.services.assistant_service import CropGuardAssistantService, sanitize_assistant_text


def _client(tmp_path: Path) -> TestClient:
    app = create_app()
    cases_repo = LocalJsonFieldCaseRepository(tmp_path / "field_cases.json")
    app.dependency_overrides[deps.get_field_case_repository] = lambda: cases_repo
    app.dependency_overrides[deps.get_assistant_service] = lambda: CropGuardAssistantService(
        field_cases=cases_repo
    )
    return TestClient(app)


def test_assistant_supports_marathi_hindi_english_and_creates_unknown_case(
    tmp_path: Path,
) -> None:
    client = _client(tmp_path)
    token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-9", "role": "farmer"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    for lang in ("mr", "hi", "en"):
        res = client.post(
            "/api/v1/assistant/turn",
            headers=headers,
            json={
                "language": lang,
                "crop_id": "soybean",
                "is_uncertain": True,
                "disagreement_flagged": True,
                "user_message": "Yellow spots on lower leaves",
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["language"] == lang
        assert body["ml_labels_preserved"] is True
        assert body["routed_to_expert"] is True
        assert body["created_case_id"].startswith("CASE-")
        assert len(body["follow_up_questions"]) == 3
        tool_names = [t["tool"] for t in body["tool_calls"]]
        assert "ask_symptom_questions" in tool_names
        assert "create_unknown_case" in tool_names
        assert "route_to_expert" in tool_names


def test_assistant_sanitizer_blocks_pesticide_dosage_hallucinations() -> None:
    unsafe = "Spray Mancozeb 2.5 g/l immediately."
    safe = sanitize_assistant_text(unsafe, "Consult a local agriculture expert.")
    assert safe == "Consult a local agriculture expert."
