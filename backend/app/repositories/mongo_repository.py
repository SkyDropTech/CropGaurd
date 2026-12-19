from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException, status

from app.repositories.field_case_repository import _derive_verification_updates
from app.schemas.field_case import (
    FieldCaseCreateRequest,
    FieldCaseRecord,
    FieldCaseUpdateRequest,
    FieldCaseVerifyRequest,
    InvestigationImageRecord,
    InvestigationStatus,
)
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
        records: list[SyncedReportRecord] = []
        for doc in cursor:
            try:
                records.append(SyncedReportRecord.model_validate(doc))
            except Exception:
                continue
        return records


class MongoFieldCaseRepository:
    """MongoDB Atlas repository for unknown-disease and disagreement cases."""

    def __init__(self, uri: str, db_name: str = "cropguard") -> None:
        db = _get_mongo_db(uri, db_name)
        self.collection = db["field_cases"]
        self.collection.create_index("case_id", unique=True)

    def create(self, payload: FieldCaseCreateRequest, submitted_by: str) -> FieldCaseRecord:
        if payload.idempotency_key:
            existing = self.collection.find_one({"idempotency_key": payload.idempotency_key}, {"_id": 0})
            if existing:
                return FieldCaseRecord.model_validate(existing)
        now = datetime.now(timezone.utc).isoformat()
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
        self.collection.insert_one(record.model_dump(mode="json"))
        return record

    def get_by_id(self, case_id: str) -> FieldCaseRecord:
        doc = self.collection.find_one({"case_id": case_id}, {"_id": 0})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field case '{case_id}' not found.",
            )
        return FieldCaseRecord.model_validate(doc)

    def list_all(
        self,
        status_filter: str | None = None,
        submitted_by: str | None = None,
    ) -> list[FieldCaseRecord]:
        query: dict = {}
        if status_filter is not None:
            query["$or"] = [
                {"verification_status": status_filter},
                {"investigation_status": status_filter},
            ]
        if submitted_by is not None:
            query["submitted_by"] = submitted_by
        cursor = self.collection.find(query, {"_id": 0}).sort("created_at", -1)
        return [FieldCaseRecord.model_validate(doc) for doc in cursor]

    def update(self, case_id: str, payload: FieldCaseUpdateRequest) -> FieldCaseRecord:
        patch = payload.model_dump(exclude_none=True, mode="json")
        patch["updated_at"] = datetime.now(timezone.utc).isoformat()
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {"$set": patch},
            projection={"_id": 0},
            return_document=True,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field case '{case_id}' not found.",
            )
        return FieldCaseRecord.model_validate(updated)

    def update_status(self, case_id: str, investigation_status: InvestigationStatus) -> FieldCaseRecord:
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {
                "$set": {
                    "investigation_status": investigation_status,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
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

    def add_image(self, case_id: str, image: InvestigationImageRecord) -> FieldCaseRecord:
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {
                "$push": {"additional_images": image.model_dump(mode="json")},
                "$set": {"updated_at": datetime.now(timezone.utc).isoformat()},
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

    def set_original_image_key(self, case_id: str, object_key: str) -> FieldCaseRecord:
        doc = self.get_by_id(case_id)
        if doc.original_image_key:
            return doc
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {
                "$set": {
                    "original_image_key": object_key,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            },
            projection={"_id": 0},
            return_document=True,
        )
        return FieldCaseRecord.model_validate(updated)

    def verify(
        self,
        case_id: str,
        payload: FieldCaseVerifyRequest,
        expert_id: str,
    ) -> FieldCaseRecord:
        updates = _derive_verification_updates(payload, expert_id)
        updated = self.collection.find_one_and_update(
            {"case_id": case_id},
            {"$set": updates},
            projection={"_id": 0},
            return_document=True,
        )
        if not updated:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field case '{case_id}' not found.",
            )
        return FieldCaseRecord.model_validate(updated)
