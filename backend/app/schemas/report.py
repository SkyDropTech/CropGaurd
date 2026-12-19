from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.core.classes import is_valid_class_id


class MobilePredictionPayload(BaseModel):
    class_id: str = Field(min_length=1, max_length=128)
    crop: str = Field(min_length=1, max_length=64)
    disease: str = Field(min_length=1, max_length=128)
    confidence: float = Field(ge=0.0, le=100.0)
    is_uncertain: bool = False
    model_version: str = Field(default="mobilenet_v3_small", max_length=64)

    @field_validator("class_id")
    @classmethod
    def validate_class_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned or not is_valid_class_id(cleaned):
            raise ValueError(
                f"Invalid class_id '{value}'. Must be a valid PlantVillage class ID or 'unknown'."
            )
        return cleaned


class CloudPrediction(BaseModel):
    class_id: str
    crop: str
    disease: str
    confidence: float = Field(ge=0.0, le=100.0)
    top1_prob: float = Field(ge=0.0, le=1.0)
    margin: float = Field(ge=0.0, le=1.0)
    is_uncertain: bool
    model_version: str
    trained_checkpoint: bool


class HybridComparison(BaseModel):
    agreement_status: Literal[
        "agreed",
        "disagreed",
        "both_uncertain",
        "mobile_uncertain",
        "cloud_uncertain",
    ]
    disagreement_flagged: bool
    review_status: Literal["synced", "pending_review", "flagged_disagreement", "reviewed"]
    reason: str


class SyncedReportRecord(BaseModel):
    server_report_id: str
    client_report_id: str
    idempotency_key: str
    farmer_id: str
    created_at: str
    synced_at: str
    image_object_key: str
    image_size_bytes: int
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    mobile_prediction: MobilePredictionPayload
    cloud_prediction: CloudPrediction
    hybrid_comparison: HybridComparison


class SyncReportResponse(BaseModel):
    duplicate: bool
    report: SyncedReportRecord
