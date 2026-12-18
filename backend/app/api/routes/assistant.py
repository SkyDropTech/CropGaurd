from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import get_assistant_service
from app.core.security import UserClaims, UserRole, require_roles
from app.schemas.assistant import AssistantTurnRequest, AssistantTurnResponse
from app.services.assistant_service import CropGuardAssistantService

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post("/turn", response_model=AssistantTurnResponse)
def assistant_turn(
    payload: AssistantTurnRequest,
    user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    service: Annotated[CropGuardAssistantService, Depends(get_assistant_service)],
) -> AssistantTurnResponse:
    return service.handle_turn(payload, farmer_id=user.sub)
