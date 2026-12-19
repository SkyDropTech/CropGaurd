from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from fastapi import UploadFile

from app.core.logging import get_logger
from app.repositories.image_storage import LocalObjectImageStorage
from app.repositories.report_repository import ReportRepository
from app.schemas.report import (
    MobilePredictionPayload,
    SyncedReportRecord,
    SyncReportResponse,
)
from app.services.cloud_inference import CloudInferenceService
from app.services.hybrid_ai import compare_hybrid_predictions

logger = get_logger("cropguard.sync")


class SyncService:
    def __init__(
        self,
        repository: ReportRepository,
        image_storage: LocalObjectImageStorage,
        cloud_inference: CloudInferenceService,
    ) -> None:
        self.repository = repository
        self.image_storage = image_storage
        self.cloud_inference = cloud_inference

    async def sync_report(
        self,
        *,
        farmer_id: str,
        client_report_id: str,
        idempotency_key: str,
        created_at: str,
        mobile_prediction: MobilePredictionPayload,
        image: UploadFile,
        latitude: float | None = None,
        longitude: float | None = None,
    ) -> SyncReportResponse:
        existing = self.repository.get_by_idempotency_key(idempotency_key)
        if existing is not None:
            logger.info("Idempotent sync hit for key=%s", idempotency_key)
            return SyncReportResponse(duplicate=True, report=existing)

        object_key, image_bytes = await self.image_storage.save_upload(image, farmer_id)
        cloud_prediction = self.cloud_inference.predict(image_bytes)
        comparison = compare_hybrid_predictions(mobile_prediction, cloud_prediction)

        record = SyncedReportRecord(
            server_report_id=f"SRV-{uuid4().hex[:10].upper()}",
            client_report_id=client_report_id,
            idempotency_key=idempotency_key,
            farmer_id=farmer_id,
            created_at=created_at,
            synced_at=datetime.now(timezone.utc).isoformat(),
            image_object_key=object_key,
            image_size_bytes=len(image_bytes),
            latitude=latitude,
            longitude=longitude,
            mobile_prediction=mobile_prediction,
            cloud_prediction=cloud_prediction,
            hybrid_comparison=comparison,
        )

        saved = self.repository.save(record)
        logger.info(
            "Synced report=%s agreement=%s flagged=%s",
            saved.server_report_id,
            comparison.agreement_status,
            comparison.disagreement_flagged,
        )
        return SyncReportResponse(duplicate=False, report=saved)
