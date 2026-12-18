from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, status

from app.schemas.field_case import FieldCaseCreateRequest, FieldCaseRecord, FieldCaseVerifyRequest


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
        record = FieldCaseRecord(
            case_id=f"CASE-{uuid4().hex[:8].upper()}",
            report_id=payload.report_id,
            submitted_by=submitted_by,
            crop_id=payload.crop_id,
            district=payload.district,
            notes=payload.notes,
            anomaly_reason=payload.anomaly_reason,
            verification_status="pending_expert_review",
            eligible_for_training=False,
            advisory_approved=False,
            created_at=datetime.now(timezone.utc).isoformat(),
        )
        with self._lock:
            items = self._read_all()
            items.insert(0, record.model_dump(mode="json"))
            self._write_all(items)
        return record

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
            records = [rec for rec in records if rec.verification_status == status_filter]
        return records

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
                    updated = record.model_copy(
                        update={
                            "verification_status": "expert_verified",
                            "eligible_for_training": True,
                            "advisory_approved": payload.advisory_approved,
                            "verified_crop": payload.verified_crop,
                            "verified_disease": payload.verified_disease,
                            "verified_by": expert_id,
                            "verified_at": datetime.now(timezone.utc).isoformat(),
                            "reviewer_notes": payload.reviewer_notes,
                        }
                    )
                    items[idx] = updated.model_dump(mode="json")
                    self._write_all(items)
                    return updated

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Field case '{case_id}' not found.",
        )
