from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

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
    user_message: str = Field(default="", max_length=800)
    district: str | None = Field(default=None, max_length=64)
    report_id: str | None = Field(default=None, max_length=64)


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
    routed_to_expert: bool = False
    ml_labels_preserved: bool = True
