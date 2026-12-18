from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.field_case import (
    ConversationTurn,
    FarmCoordinates,
    InvestigationStatus,
    OriginalAIAnalysis,
)

AssistantLanguage = Literal["mr", "hi", "en"]
AllowedToolName = Literal[
    "ask_symptom_questions",
    "request_more_photos",
    "create_unknown_case",
    "route_to_expert",
]


class AssistantTurnRequest(BaseModel):
    language: AssistantLanguage = "mr"
    crop_id: str = Field(default="unknown", max_length=64)
    mobile_class_id: str = Field(default="unknown", max_length=128)
    is_uncertain: bool = True
    disagreement_flagged: bool = False
    user_message: str = Field(default="", max_length=1000)
    district: str | None = Field(default=None, max_length=64)
    taluka: str | None = Field(default=None, max_length=64)
    village: str | None = Field(default=None, max_length=64)
    coordinates: FarmCoordinates | None = None
    report_id: str | None = Field(default=None, max_length=64)
    case_id: str | None = Field(default=None, max_length=64)
    idempotency_key: str | None = Field(default=None, max_length=128)
    current_topic: str | None = Field(default=None, max_length=64)
    skip_current_question: bool = False
    finalize_investigation: bool = False
    collected_slots: dict[str, Any] = Field(default_factory=dict)
    asked_topics: list[str] = Field(default_factory=list)
    skipped_topics: list[str] = Field(default_factory=list)
    uploaded_image_purposes: list[str] = Field(default_factory=list)
    conversation_history: list[ConversationTurn] = Field(default_factory=list)
    ai_analysis: OriginalAIAnalysis | None = None


class AssistantToolCall(BaseModel):
    tool: AllowedToolName
    arguments: dict[str, str | bool | list[str]] = Field(default_factory=dict)


class AssistantTurnResponse(BaseModel):
    language: AssistantLanguage
    reply: str
    follow_up_questions: list[str]
    request_more_photos: bool
    safe_preliminary_guidance: str
    tool_calls: list[AssistantToolCall]
    created_case_id: str | None = None
    case_id: str | None = None
    routed_to_expert: bool = False
    ml_labels_preserved: bool = True
    next_topic: str | None = None
    recommended_photo_purposes: list[str] = Field(default_factory=list)
    collected_slots: dict[str, Any] = Field(default_factory=dict)
    asked_topics: list[str] = Field(default_factory=list)
    skipped_topics: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    investigation_status: InvestigationStatus = "Information Collection In Progress"
    investigation_complete: bool = False
    ai_summary: str | None = None
    quick_replies: list[str] = Field(default_factory=list)
