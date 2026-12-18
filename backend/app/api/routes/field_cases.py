from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.api.deps import get_field_case_repository, get_image_storage
from app.core.security import UserClaims, UserRole, require_roles
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.repositories.image_storage import LocalObjectImageStorage
from app.schemas.field_case import (
    FieldCaseCreateRequest,
    FieldCaseRecord,
    FieldCaseStatusUpdateRequest,
    FieldCaseUpdateRequest,
    FieldCaseVerifyRequest,
    ImagePurpose,
    InvestigationImageRecord,
)

router = APIRouter(prefix="/field-cases", tags=["field-cases"])

OFFICER_ROLES = {UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN}


def _ensure_case_access(record: FieldCaseRecord, user: UserClaims) -> None:
    if user.role in OFFICER_ROLES:
        return
    if record.submitted_by != user.sub:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to access this investigation case.",
        )


@router.post("", response_model=FieldCaseRecord)
def create_field_case(
    payload: FieldCaseCreateRequest,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> FieldCaseRecord:
    return repository.create(payload, submitted_by=user.sub)


@router.get("/my", response_model=list[FieldCaseRecord])
def list_my_field_cases(
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> list[FieldCaseRecord]:
    return repository.list_all(submitted_by=user.sub)


@router.get("", response_model=list[FieldCaseRecord])
def list_field_cases(
    _user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
    status: str | None = Query(default=None),
) -> list[FieldCaseRecord]:
    return repository.list_all(status_filter=status)


@router.get("/{case_id}", response_model=FieldCaseRecord)
def get_field_case(
    case_id: str,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> FieldCaseRecord:
    record = repository.get_by_id(case_id)
    _ensure_case_access(record, user)
    return record


@router.patch("/{case_id}", response_model=FieldCaseRecord)
def update_field_case(
    case_id: str,
    payload: FieldCaseUpdateRequest,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> FieldCaseRecord:
    record = repository.get_by_id(case_id)
    _ensure_case_access(record, user)
    return repository.update(case_id, payload)


@router.patch("/{case_id}/status", response_model=FieldCaseRecord)
def update_field_case_status(
    case_id: str,
    payload: FieldCaseStatusUpdateRequest,
    _user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> FieldCaseRecord:
    return repository.update_status(case_id, payload.investigation_status)


@router.post("/{case_id}/images", response_model=FieldCaseRecord)
async def upload_investigation_image(
    case_id: str,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
    image_storage: Annotated[LocalObjectImageStorage, Depends(get_image_storage)],
    image: Annotated[UploadFile, File()],
    purpose: Annotated[ImagePurpose, Form()] = "other",
    description: Annotated[str | None, Form(max_length=300)] = None,
) -> FieldCaseRecord:
    record = repository.get_by_id(case_id)
    _ensure_case_access(record, user)

    object_key, _ = await image_storage.save_upload(image, farmer_id=record.submitted_by)
    if purpose == "original_scan":
        return repository.set_original_image_key(case_id, object_key)

    image_record = InvestigationImageRecord(
        image_id=f"IMG-{uuid4().hex[:8].upper()}",
        object_key=object_key,
        purpose=purpose,
        description=description,
        mime_type=(image.content_type or "image/jpeg").lower(),
        uploaded_at=datetime.now(timezone.utc).isoformat(),
    )
    return repository.add_image(case_id, image_record)


@router.get("/{case_id}/media")
def get_investigation_media(
    case_id: str,
    object_key: Annotated[str, Query(min_length=3, max_length=300)],
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
    image_storage: Annotated[LocalObjectImageStorage, Depends(get_image_storage)],
) -> FileResponse:
    record = repository.get_by_id(case_id)
    _ensure_case_access(record, user)

    allowed_keys = {
        *(img.object_key for img in record.additional_images),
    }
    if record.original_image_key:
        allowed_keys.add(record.original_image_key)

    if object_key not in allowed_keys:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Requested media does not belong to this case.",
        )

    root = image_storage.root_dir.resolve()
    target = (root / object_key).resolve()
    if root not in target.parents or not target.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Image file not found on storage.",
        )
    return FileResponse(target)


@router.post("/{case_id}/verify", response_model=FieldCaseRecord)
def verify_field_case(
    case_id: str,
    payload: FieldCaseVerifyRequest,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.EXPERT, UserRole.ADMIN)),
    ],
    repository: Annotated[LocalJsonFieldCaseRepository, Depends(get_field_case_repository)],
) -> FieldCaseRecord:
    return repository.verify(case_id, payload, expert_id=user.sub)
