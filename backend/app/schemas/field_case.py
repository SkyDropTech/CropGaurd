from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

InvestigationStatus = Literal[
    "New Anomaly",
    "Information Collection In Progress",
    "Awaiting Officer Review",
    "Under Expert Review",
    "Additional Information Requested",
    "Verified",
    "Unresolved",
]

ImagePurpose = Literal[
    "original_scan",
    "close_up_leaf",
    "entire_plant",
    "leaf_underside",
    "another_plant",
    "field_distribution",
    "other",
]

VerificationOutcome = Literal[
    "known_disease",
    "unknown_disease",
    "non_disease_issue",
    "additional_info_requested",
    "insufficient_evidence",
]

ReviewPriority = Literal["high", "normal", "low"]


class InvestigationImageRecord(BaseModel):
    image_id: str
    object_key: str
    purpose: ImagePurpose = "other"
    description: str | None = None
    mime_type: str = "image/jpeg"
    uploaded_at: str


class OriginalAIAnalysis(BaseModel):
    mobile_class_id: str | None = None
    mobile_crop: str | None = None
    mobile_disease: str | None = None
    mobile_confidence: float | None = None
    is_uncertain: bool = True
    cloud_class_id: str | None = None
    cloud_crop: str | None = None
    cloud_disease: str | None = None
    cloud_confidence: float | None = None
    disagreement_flagged: bool = False
    model_version: str | None = None


class FarmCoordinates(BaseModel):
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    consented: bool = True


class ConversationTurn(BaseModel):
    role: Literal["assistant", "farmer"]
    text: str = Field(max_length=1200)
    timestamp: str
    topic: str | None = None
    skipped: bool = False


class EnvironmentalConditions(BaseModel):
    recent_rainfall: str | None = None
    irrigation_frequency: str | None = None
    recent_fertilizer_or_pesticide: str | None = None
    unusual_weather: str | None = None


class TreatmentHistory(BaseModel):
    tried_treatment: str | None = None
    product_or_practice: str | None = None
    outcome: str | None = None


class FieldCaseCreateRequest(BaseModel):
    idempotency_key: str | None = Field(default=None, max_length=128)
    report_id: str | None = Field(default=None, max_length=64)
    crop_id: str = Field(min_length=1, max_length=64)
    crop_variety: str | None = Field(default=None, max_length=128)
    growth_stage: str | None = Field(default=None, max_length=128)
    planting_date: str | None = Field(default=None, max_length=64)
    district: str | None = Field(default=None, max_length=64)
    taluka: str | None = Field(default=None, max_length=64)
    village: str | None = Field(default=None, max_length=64)
    coordinates: FarmCoordinates | None = None
    farmer_contact: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=1000)
    anomaly_reason: str = Field(default="unsupported_crop_or_unknown", max_length=128)
    original_image_key: str | None = Field(default=None, max_length=256)
    ai_analysis: OriginalAIAnalysis | None = None
    symptoms: list[str] = Field(default_factory=list)
    affected_plants_count: str | None = Field(default=None, max_length=64)
    field_spread: str | None = Field(default=None, max_length=128)
    symptom_timeline: str | None = Field(default=None, max_length=256)
    environmental_conditions: EnvironmentalConditions | None = None
    treatment_history: TreatmentHistory | None = None
    conversation_history: list[ConversationTurn] = Field(default_factory=list)
    structured_answers: dict[str, Any] = Field(default_factory=dict)
    missing_information: list[str] = Field(default_factory=list)
    ai_summary: str | None = Field(default=None, max_length=2000)
    investigation_status: InvestigationStatus = "New Anomaly"
    priority: ReviewPriority = "normal"


class FieldCaseUpdateRequest(BaseModel):
    crop_id: str | None = Field(default=None, max_length=64)
    crop_variety: str | None = Field(default=None, max_length=128)
    growth_stage: str | None = Field(default=None, max_length=128)
    planting_date: str | None = Field(default=None, max_length=64)
    district: str | None = Field(default=None, max_length=64)
    taluka: str | None = Field(default=None, max_length=64)
    village: str | None = Field(default=None, max_length=64)
    coordinates: FarmCoordinates | None = None
    notes: str | None = Field(default=None, max_length=1000)
    symptoms: list[str] | None = None
    affected_plants_count: str | None = Field(default=None, max_length=64)
    field_spread: str | None = Field(default=None, max_length=128)
    symptom_timeline: str | None = Field(default=None, max_length=256)
    environmental_conditions: EnvironmentalConditions | None = None
    treatment_history: TreatmentHistory | None = None
    conversation_history: list[ConversationTurn] | None = None
    structured_answers: dict[str, Any] | None = None
    missing_information: list[str] | None = None
    ai_summary: str | None = Field(default=None, max_length=2000)
    investigation_status: InvestigationStatus | None = None
    priority: ReviewPriority | None = None


class FieldCaseVerifyRequest(BaseModel):
    verified_crop: str = Field(min_length=1, max_length=64)
    verified_disease: str = Field(min_length=1, max_length=128)
    advisory_approved: bool = False
    reviewer_notes: str | None = Field(default=None, max_length=1000)
    verification_outcome: VerificationOutcome = "known_disease"
    expert_observations: str | None = Field(default=None, max_length=1500)
    recommended_next_steps: str | None = Field(default=None, max_length=1500)
    investigation_status: InvestigationStatus | None = None


class FieldCaseStatusUpdateRequest(BaseModel):
    investigation_status: InvestigationStatus


class FieldCaseRecord(BaseModel):
    case_id: str
    idempotency_key: str | None = None
    report_id: str | None = None
    submitted_by: str
    farmer_contact: str | None = None
    crop_id: str
    crop_variety: str | None = None
    growth_stage: str | None = None
    planting_date: str | None = None
    district: str | None = None
    taluka: str | None = None
    village: str | None = None
    coordinates: FarmCoordinates | None = None
    notes: str | None = None
    anomaly_reason: str
    original_image_key: str | None = None
    additional_images: list[InvestigationImageRecord] = Field(default_factory=list)
    ai_analysis: OriginalAIAnalysis | None = None
    symptoms: list[str] = Field(default_factory=list)
    affected_plants_count: str | None = None
    field_spread: str | None = None
    symptom_timeline: str | None = None
    environmental_conditions: EnvironmentalConditions | None = None
    treatment_history: TreatmentHistory | None = None
    conversation_history: list[ConversationTurn] = Field(default_factory=list)
    structured_answers: dict[str, Any] = Field(default_factory=dict)
    missing_information: list[str] = Field(default_factory=list)
    ai_summary: str | None = None
    investigation_status: InvestigationStatus = "New Anomaly"
    priority: ReviewPriority = "normal"
    verification_status: Literal["pending_expert_review", "expert_verified", "rejected"]
    verification_outcome: VerificationOutcome | None = None
    eligible_for_training: bool = False
    advisory_approved: bool = False
    verified_crop: str | None = None
    verified_disease: str | None = None
    verified_by: str | None = None
    verified_at: str | None = None
    reviewer_notes: str | None = None
    expert_observations: str | None = None
    recommended_next_steps: str | None = None
    created_at: str
    updated_at: str | None = None
