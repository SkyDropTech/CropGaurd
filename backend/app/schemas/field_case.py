from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class FieldCaseCreateRequest(BaseModel):
    report_id: str | None = Field(default=None, max_length=64)
    crop_id: str = Field(min_length=1, max_length=64)
    district: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=500)
    anomaly_reason: str = Field(default="unsupported_crop_or_unknown", max_length=128)


class FieldCaseVerifyRequest(BaseModel):
    verified_crop: str = Field(min_length=1, max_length=64)
    verified_disease: str = Field(min_length=1, max_length=128)
    advisory_approved: bool = False
    reviewer_notes: str | None = Field(default=None, max_length=500)


class FieldCaseRecord(BaseModel):
    case_id: str
    report_id: str | None = None
    submitted_by: str
    crop_id: str
    district: str | None = None
    notes: str | None = None
    anomaly_reason: str
    verification_status: Literal["pending_expert_review", "expert_verified", "rejected"]
    eligible_for_training: bool = False
    advisory_approved: bool = False
    verified_crop: str | None = None
    verified_disease: str | None = None
    verified_by: str | None = None
    verified_at: str | None = None
    reviewer_notes: str | None = None
    created_at: str
