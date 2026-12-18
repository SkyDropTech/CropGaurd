from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException, status

from app.schemas.field_case import FieldCaseCreateRequest, FieldCaseRecord, FieldCaseVerifyRequest
from app.schemas.report import SyncedReportRecord


def _get_mongo_db(uri: str, db_name: str):
    from pymongo import MongoClient

    client = MongoClient(uri, serverSelectionTimeoutMS=5000)
    return client[db_name]


class MongoReportRepository:
    """MongoDB Atlas repository for synced reports with unique idempotency_key index."""

    def __init__(self, uri: str, db_name: str = "cropguard") -> None:
        db = _get_mongo_db(uri, db_name)
        self.collection = db["reports"]
        self.collection.create_index("idempotency_key", unique=True)
        self.collection.create_index("farmer_id")

    def get_by_idempotency_key(self, idempotency_key: str) -> SyncedReportRecord | None:
        doc = self.collection.find_one({"idempotency_key": idempotency_key}, {"_id": 0})
        return SyncedReportRecord.model_validate(doc) if doc else None

    def save(self, record: SyncedReportRecord) -> SyncedReportRecord:
        existing = self.get_by_idempotency_key(record.idempotency_key)
        if existing is not None:
            return existing
        self.collection.insert_one(record.model_dump(mode="json"))
        return record

    def list_all(self, farmer_id: str | None = None) -> list[SyncedReportRecord]:
        query = {"farmer_id": farmer_id} if farmer_id is not None else {}
        cursor = self.collection.find(query, {"_id": 0}).sort("synced_at", -1)
        return [SyncedReportRecord.model_validate(doc) for doc in cursor]


class MongoFieldCaseRepository:
    """MongoDB Atlas repository for unknown-disease and disagreement cases."""

    def __init__(self, uri: str, db_name: str = "cropguard") -> None:
        db = _get_mongo_db(uri, db_name)
        self.collection = db["field_cases"]
        self.collection.create_index("case_id", unique=True)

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
        self.collection.insert_one(record.model_dump(mode="json"))
        return record

    def list_all(
        self,
        status_filter: str | None = None,
        submitted_by: str | None = None,
    ) -> list[FieldCaseRecord]:
        query: dict[str, str] = {}
        if status_filter is not None:
            query["verification_status"] = status_filter
        if submitted_by is not None:
            query["submitted_by"] = submitted_by
        cursor = self.collection.find(query, {"_id": 0}).sort("created_at", -1)
        return [FieldCaseRecord.model_validate(doc) for doc in cursor]

    def verify(
        self,
        case_id: str,
        payload: FieldCaseVerifyRequest,
        expert_id: str,
    ) -> FieldCaseRecord:
        now = datetime.now(timezone.utc).isoformat()
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {
                "$set": {
                    "verification_status": "expert_verified",
                    "eligible_for_training": True,
                    "advisory_approved": payload.advisory_approved,
                    "verified_crop": payload.verified_crop,
                    "verified_disease": payload.verified_disease,
                    "verified_by": expert_id,
                    "verified_at": now,
                    "reviewer_notes": payload.reviewer_notes,
                }
            },
            projection={"_id": 0},
            return_document=True,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field case '{case_id}' not found.",
            )
        return FieldCaseRecord.model_validate(updated)
