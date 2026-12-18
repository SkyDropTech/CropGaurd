from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, status

from app.schemas.field_case import (
    FieldCaseCreateRequest,
    FieldCaseRecord,
    FieldCaseUpdateRequest,
    FieldCaseVerifyRequest,
    InvestigationImageRecord,
    InvestigationStatus,
)


def _derive_verification_updates(
    payload: FieldCaseVerifyRequest,
    expert_id: str,
) -> dict:
    outcome = payload.verification_outcome
    if outcome == "known_disease":
        v_status = "expert_verified"
        eligible = True
        inv_status = payload.investigation_status or "Verified"
    elif outcome in ("unknown_disease", "non_disease_issue"):
        v_status = "expert_verified"
        eligible = False
        inv_status = payload.investigation_status or "Verified"
    elif outcome == "additional_info_requested":
        v_status = "pending_expert_review"
        eligible = False
        inv_status = payload.investigation_status or "Additional Information Requested"
    else:  # insufficient_evidence
        v_status = "rejected"
        eligible = False
        inv_status = payload.investigation_status or "Unresolved"

    return {
        "verification_status": v_status,
        "verification_outcome": outcome,
        "investigation_status": inv_status,
        "eligible_for_training": eligible,
        "advisory_approved": payload.advisory_approved,
        "verified_crop": payload.verified_crop,
        "verified_disease": payload.verified_disease,
        "verified_by": expert_id,
        "verified_at": datetime.now(timezone.utc).isoformat(),
        "reviewer_notes": payload.reviewer_notes,
        "expert_observations": payload.expert_observations,
        "recommended_next_steps": payload.recommended_next_steps,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }


class LocalJsonFieldCaseRepository:
    """Stores unknown/anomaly field cases separately from verified training data."""

    def __init__(self, cases_file: Path) -> None:
        self.cases_file = cases_file
        self._lock = threading.Lock()

    def _read_all(self) -> list[dict]:
        if not self.cases_file.exists():
            return []
        raw = self.cases_file.read_text(encoding="utf-8")
        if not raw.strip():
            return []
        data = json.loads(raw)
        return data if isinstance(data, list) else []

    def _write_all(self, items: list[dict]) -> None:
        self.cases_file.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.cases_file.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(items, indent=2), encoding="utf-8")
        tmp_path.replace(self.cases_file)

    def create(self, payload: FieldCaseCreateRequest, submitted_by: str) -> FieldCaseRecord:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock:
            items = self._read_all()
            if payload.idempotency_key:
                for item in items:
                    if item.get("idempotency_key") == payload.idempotency_key:
                        return FieldCaseRecord.model_validate(item)

            record = FieldCaseRecord(
                case_id=f"CASE-{uuid4().hex[:8].upper()}",
                idempotency_key=payload.idempotency_key,
                report_id=payload.report_id,
                submitted_by=submitted_by,
                farmer_contact=payload.farmer_contact,
                crop_id=payload.crop_id,
                crop_variety=payload.crop_variety,
                growth_stage=payload.growth_stage,
                planting_date=payload.planting_date,
                district=payload.district,
                taluka=payload.taluka,
                village=payload.village,
                coordinates=payload.coordinates,
                notes=payload.notes,
                anomaly_reason=payload.anomaly_reason,
                original_image_key=payload.original_image_key,
                ai_analysis=payload.ai_analysis,
                symptoms=payload.symptoms,
                affected_plants_count=payload.affected_plants_count,
                field_spread=payload.field_spread,
                symptom_timeline=payload.symptom_timeline,
                environmental_conditions=payload.environmental_conditions,
                treatment_history=payload.treatment_history,
                conversation_history=payload.conversation_history,
                structured_answers=payload.structured_answers,
                missing_information=payload.missing_information,
                ai_summary=payload.ai_summary,
                investigation_status=payload.investigation_status,
                priority=payload.priority,
                verification_status="pending_expert_review",
                eligible_for_training=False,
                advisory_approved=False,
                created_at=now,
                updated_at=now,
            )
            items.insert(0, record.model_dump(mode="json"))
            self._write_all(items)
        return record

    def get_by_id(self, case_id: str) -> FieldCaseRecord:
        with self._lock:
            for item in self._read_all():
                if item.get("case_id") == case_id:
                    return FieldCaseRecord.model_validate(item)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )

    def list_all(
        self,
        status_filter: str | None = None,
        submitted_by: str | None = None,
    ) -> list[FieldCaseRecord]:
        with self._lock:
            records = [FieldCaseRecord.model_validate(item) for item in self._read_all()]
        if submitted_by is not None:
            records = [rec for rec in records if rec.submitted_by == submitted_by]
        if status_filter is not None:
            records = [
                rec
                for rec in records
                if rec.verification_status == status_filter or rec.investigation_status == status_filter
            ]
        return records

    def update(self, case_id: str, payload: FieldCaseUpdateRequest) -> FieldCaseRecord:
        patch = payload.model_dump(exclude_none=True)
        patch["updated_at"] = datetime.now(timezone.utc).isoformat()
        with self._lock:
            items = self._read_all()
            for idx, item in enumerate(items):
                if item.get("case_id") == case_id:
                    record = FieldCaseRecord.model_validate(item)
                    updated = record.model_copy(update=patch)
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )

    def update_status(self, case_id: str, investigation_status: InvestigationStatus) -> FieldCaseRecord:
        with self._lock:
            items = self._read_all()
            for idx, item in enumerate(items):
                if item.get("case_id") == case_id:
                    record = FieldCaseRecord.model_validate(item)
                    updated = record.model_copy(
                        update={
                            "investigation_status": investigation_status,
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )

    def add_image(self, case_id: str, image: InvestigationImageRecord) -> FieldCaseRecord:
        with self._lock:
            items = self._read_all()
            for idx, item in enumerate(items):
                if item.get("case_id") == case_id:
                    record = FieldCaseRecord.model_validate(item)
                    next_images = [*record.additional_images, image]
                    updated = record.model_copy(
                        update={
                            "additional_images": next_images,
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )

    def set_original_image_key(self, case_id: str, object_key: str) -> FieldCaseRecord:
        with self._lock:
            items = self._read_all()
            for idx, item in enumerate(items):
                if item.get("case_id") == case_id:
                    record = FieldCaseRecord.model_validate(item)
                    updated = record.model_copy(
                        update={
                            "original_image_key": record.original_image_key or object_key,
                            "updated_at": datetime.now(timezone.utc).isoformat(),
                        }
                    )
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )

    def verify(
        self,
        case_id: str,
        payload: FieldCaseVerifyRequest,
        expert_id: str,
    ) -> FieldCaseRecord:
        with self._lock:
            items = self._read_all()
            for idx, item in enumerate(items):
                if item.get("case_id") == case_id:
                    record = FieldCaseRecord.model_validate(item)
                    updated = record.model_copy(update=_derive_verification_updates(payload, expert_id))
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )
