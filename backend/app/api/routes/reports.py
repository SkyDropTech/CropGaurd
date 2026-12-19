from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import ValidationError

from app.api.deps import get_report_repository, get_sync_service
from app.core.security import UserClaims, UserRole, get_current_user, require_roles
from app.repositories.report_repository import LocalJsonReportRepository
from app.schemas.report import (
    MobilePredictionPayload,
    SyncedReportRecord,
    SyncReportResponse,
)
from app.services.sync_service import SyncService

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/sync", response_model=SyncReportResponse)
async def sync_report(
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.ADMIN)),
    ],
    sync_service: Annotated[SyncService, Depends(get_sync_service)],
    client_report_id: Annotated[str, Form(min_length=2, max_length=64)],
    idempotency_key: Annotated[str, Form(min_length=4, max_length=128)],
    created_at: Annotated[str, Form(min_length=4, max_length=64)],
    mobile_prediction_json: Annotated[str, Form()],
    image: Annotated[UploadFile, File()],
    latitude: Annotated[float | None, Form(ge=-90.0, le=90.0)] = None,
    longitude: Annotated[float | None, Form(ge=-180.0, le=180.0)] = None,
) -> SyncReportResponse:
    try:
        mobile_prediction = MobilePredictionPayload.model_validate_json(mobile_prediction_json)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Invalid mobile_prediction_json payload: {exc.errors()}",
        ) from exc

    return await sync_service.sync_report(
        farmer_id=user.sub,
        client_report_id=client_report_id,
        idempotency_key=idempotency_key,
        created_at=created_at,
        mobile_prediction=mobile_prediction,
        image=image,
        latitude=latitude,
        longitude=longitude,
    )


@router.get("", response_model=list[SyncedReportRecord])
def list_reports(
    user: Annotated[UserClaims, Depends(get_current_user)],
    repository: Annotated[LocalJsonReportRepository, Depends(get_report_repository)],
) -> list[SyncedReportRecord]:
    if user.role in {UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN}:
        return repository.list_all(farmer_id=None)
    return repository.list_all(farmer_id=user.sub)
