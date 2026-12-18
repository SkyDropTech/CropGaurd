from __future__ import annotations

from pydantic import BaseModel, Field

from app.core.security import UserRole


class TokenIssueRequest(BaseModel):
    user_id: str = Field(min_length=2, max_length=64)
    role: UserRole = UserRole.FARMER


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: UserRole


class RegisterRequest(BaseModel):
    user_id: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = UserRole.FARMER


class LoginRequest(BaseModel):
    user_id: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=8, max_length=128)
