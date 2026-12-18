from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_settings, get_user_repository
from app.core.security import UserRole, create_access_token
from app.repositories.user_repository import LocalJsonUserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenIssueRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse)
def register_user(
    payload: RegisterRequest,
    users: Annotated[LocalJsonUserRepository, Depends(get_user_repository)],
) -> TokenResponse:
    settings = get_settings()
    # Self-registration is restricted to farmer role; elevated roles require admin provisioning.
    assigned_role = UserRole.FARMER if settings.env == "production" else payload.role
    role = users.register(payload.user_id, payload.password, assigned_role)
    token = create_access_token(subject=payload.user_id, role=role, settings=settings)
    return TokenResponse(access_token=token, role=role)


@router.post("/login", response_model=TokenResponse)
def login_user(
    payload: LoginRequest,
    users: Annotated[LocalJsonUserRepository, Depends(get_user_repository)],
) -> TokenResponse:
    settings = get_settings()
    role = users.authenticate(payload.user_id, payload.password)
    token = create_access_token(subject=payload.user_id, role=role, settings=settings)
    return TokenResponse(access_token=token, role=role)


@router.post("/token", response_model=TokenResponse)
def issue_dev_token(payload: TokenIssueRequest) -> TokenResponse:
    settings = get_settings()
    if settings.env == "production":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Development token issuance is disabled in production.",
        )

    token = create_access_token(
        subject=payload.user_id,
        role=payload.role,
        settings=settings,
    )
    return TokenResponse(access_token=token, role=payload.role)
