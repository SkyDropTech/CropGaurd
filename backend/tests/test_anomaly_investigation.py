from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app.api import deps
from app.main import create_app
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.repositories.image_storage import LocalObjectImageStorage
from app.services.assistant_service import CropGuardAssistantService


def _client(tmp_path: Path) -> TestClient:
    app = create_app()
    cases_repo = LocalJsonFieldCaseRepository(tmp_path / "field_cases.json")
    image_storage = LocalObjectImageStorage(root_dir=tmp_path / "storage")
    app.dependency_overrides[deps.get_field_case_repository] = lambda: cases_repo
    app.dependency_overrides[deps.get_image_storage] = lambda: image_storage
    app.dependency_overrides[deps.get_assistant_service] = lambda: CropGuardAssistantService(
        field_cases=cases_repo
    )
    return TestClient(app)


def test_adaptive_multi_turn_investigation_and_multi_image_officer_verification(
    tmp_path: Path,
) -> None:
    client = _client(tmp_path)
    farmer_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "farmer-42", "role": "farmer"},
    ).json()["access_token"]
    expert_token = client.post(
        "/api/v1/auth/token",
        json={"user_id": "expert-7", "role": "expert"},
    ).json()["access_token"]
    f_headers = {"Authorization": f"Bearer {farmer_token}"}
    e_headers = {"Authorization": f"Bearer {expert_token}"}

    # Turn 1: Farmer describes yellowing tomato leaves
    t1 = client.post(
        "/api/v1/assistant/turn",
        headers=f_headers,
        json={
            "language": "en",
            "crop_id": "Tomato",
            "mobile_class_id": "unknown",
            "is_uncertain": True,
            "user_message": "My tomato leaves are turning yellow.",
            "current_topic": "symptoms_summary",
            "asked_topics": ["symptoms_summary"],
            "idempotency_key": "inv-idem-1",
            "district": "Pune",
            "village": "Baramati",
            "coordinates": {"lat": 18.151, "lng": 74.577, "consented": True},
            "ai_analysis": {
                "mobile_class_id": "unknown",
                "mobile_crop": "Tomato",
                "mobile_disease": "Uncertain",
                "mobile_confidence": 41.2,
                "is_uncertain": True,
                "model_version": "mobilenet_v3_small",
            },
        },
    )
    assert t1.status_code == 200
    b1 = t1.json()
    case_id = b1["case_id"]
    assert case_id.startswith("CASE-")
    assert b1["next_topic"] == "symptom_location"
    assert "edges" in b1["reply"].lower()

    # Turn 2: Farmer clarifies edges -> adaptive follow-up asks drying vs colour
    t2 = client.post(
        "/api/v1/assistant/turn",
        headers=f_headers,
        json={
            "language": "en",
            "crop_id": "Tomato",
            "case_id": case_id,
            "user_message": "Mostly around the edges.",
            "current_topic": b1["next_topic"],
            "collected_slots": b1["collected_slots"],
            "asked_topics": b1["asked_topics"],
            "skipped_topics": b1["skipped_topics"],
            "district": "Pune",
            "village": "Baramati",
        },
    )
    assert t2.status_code == 200
    b2 = t2.json()
    assert b2["case_id"] == case_id
    assert b2["next_topic"] == "symptom_progression"
    assert "drying" in b2["reply"].lower()

    # Turn 3: Farmer says edges are drying -> moves to affected plant count
    t3 = client.post(
        "/api/v1/assistant/turn",
        headers=f_headers,
        json={
            "language": "en",
            "crop_id": "Tomato",
            "case_id": case_id,
            "user_message": "The edges are drying.",
            "current_topic": b2["next_topic"],
            "collected_slots": b2["collected_slots"],
            "asked_topics": b2["asked_topics"],
            "skipped_topics": b2["skipped_topics"],
        },
    )
    assert t3.status_code == 200
    b3 = t3.json()
    assert b3["next_topic"] == "affected_plants_count"

    # Turn 4: Farmer answers 15 plants, then skips next question
    t4 = client.post(
        "/api/v1/assistant/turn",
        headers=f_headers,
        json={
            "language": "en",
            "crop_id": "Tomato",
            "case_id": case_id,
            "user_message": "Around 15 plants",
            "current_topic": b3["next_topic"],
            "collected_slots": b3["collected_slots"],
            "asked_topics": b3["asked_topics"],
            "skipped_topics": b3["skipped_topics"],
        },
    )
    assert t4.status_code == 200
    b4 = t4.json()
    assert b4["collected_slots"]["affected_plants_count"] == "Around 15 plants"

    t5_skip = client.post(
        "/api/v1/assistant/turn",
        headers=f_headers,
        json={
            "language": "en",
            "crop_id": "Tomato",
            "case_id": case_id,
            "skip_current_question": True,
            "finalize_investigation": True,
            "current_topic": b4["next_topic"],
            "collected_slots": b4["collected_slots"],
            "asked_topics": b4["asked_topics"],
            "skipped_topics": b4["skipped_topics"],
        },
    )
    assert t5_skip.status_code == 200
    b5 = t5_skip.json()
    assert b5["investigation_complete"] is True
    assert b5["investigation_status"] == "Awaiting Officer Review"
    assert b4["next_topic"] in b5["skipped_topics"]

    # Upload original scan + 2 additional photos without overwriting original
    orig_up = client.post(
        f"/api/v1/field-cases/{case_id}/images",
        headers=f_headers,
        files={"image": ("orig.jpg", b"\xff\xd8\xff\xe0orig", "image/jpeg")},
        data={"purpose": "original_scan"},
    )
    assert orig_up.status_code == 200
    assert orig_up.json()["original_image_key"] is not None
    orig_key = orig_up.json()["original_image_key"]

    extra_1 = client.post(
        f"/api/v1/field-cases/{case_id}/images",
        headers=f_headers,
        files={"image": ("closeup.png", b"\x89PNGcloseup", "image/png")},
        data={"purpose": "close_up_leaf", "description": "Leaf margin necrosis"},
    )
    assert extra_1.status_code == 200
    extra_2 = client.post(
        f"/api/v1/field-cases/{case_id}/images",
        headers=f_headers,
        files={"image": ("plant.webp", b"RIFFplant", "image/webp")},
        data={"purpose": "entire_plant", "description": "Whole plant wilting"},
    )
    assert extra_2.status_code == 200
    detail = extra_2.json()
    assert detail["original_image_key"] == orig_key
    assert len(detail["additional_images"]) == 2

    # Officer fetches case media securely
    media_res = client.get(
        f"/api/v1/field-cases/{case_id}/media",
        headers=e_headers,
        params={"object_key": detail["additional_images"][0]["object_key"]},
    )
    assert media_res.status_code == 200
    assert media_res.content == b"\x89PNGcloseup"

    # Idempotent retry does not create duplicate case
    dup_res = client.post(
        "/api/v1/field-cases",
        headers=f_headers,
        json={"idempotency_key": "inv-idem-1", "crop_id": "Tomato"},
    )
    assert dup_res.status_code == 200
    assert dup_res.json()["case_id"] == case_id

    # Officer updates status to Under Expert Review and verifies as non-disease issue
    st_res = client.patch(
        f"/api/v1/field-cases/{case_id}/status",
        headers=e_headers,
        json={"investigation_status": "Under Expert Review"},
    )
    assert st_res.status_code == 200
    assert st_res.json()["investigation_status"] == "Under Expert Review"

    ver_res = client.post(
        f"/api/v1/field-cases/{case_id}/verify",
        headers=e_headers,
        json={
            "verified_crop": "Tomato",
            "verified_disease": "Potassium Deficiency",
            "verification_outcome": "non_disease_issue",
            "expert_observations": "Marginal leaf scorch without fungal lesions.",
            "recommended_next_steps": "Soil potash test and balanced fertigation.",
            "advisory_approved": True,
        },
    )
    assert ver_res.status_code == 200
    verified = ver_res.json()
    assert verified["investigation_status"] == "Verified"
    assert verified["eligible_for_training"] is False
    assert verified["ai_analysis"]["mobile_class_id"] == "unknown"
    assert verified["verified_disease"] == "Potassium Deficiency"
