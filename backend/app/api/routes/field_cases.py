from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_field_case_repository
from app.core.security import UserClaims, UserRole, require_roles
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.schemas.field_case import (
    FieldCaseCreateRequest,
    FieldCaseRecord,
    FieldCaseVerifyRequest,
)

router = APIRouter(prefix="/field-cases", tags=["field-cases"])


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
