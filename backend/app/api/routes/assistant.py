from __future__ import annotations

import os
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status

from app.api.deps import get_assistant_service
from app.core.logging import get_logger
from app.core.security import UserClaims, UserRole, require_roles
from app.schemas.assistant import AssistantLanguage, AssistantTurnRequest, AssistantTurnResponse
from app.services.assistant_service import CropGuardAssistantService

router = APIRouter(prefix="/assistant", tags=["assistant"])
logger = get_logger("cropguard.assistant.voice")


def _chunk_text(text: str, max_len: int = 180) -> list[str]:
    words = text.split()
    chunks: list[str] = []
    current: list[str] = []
    current_len = 0
    for word in words:
        add_len = len(word) + (1 if current else 0)
        if current and current_len + add_len > max_len:
            chunks.append(" ".join(current))
            current = [word]
            current_len = len(word)
        else:
            current.append(word)
            current_len += add_len
    if current:
        chunks.append(" ".join(current))
    return chunks or [text[:max_len]]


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


@router.get("/tts")
async def text_to_speech(
    text: Annotated[str, Query(min_length=1, max_length=1000)],
    lang: AssistantLanguage = Query(default="mr"),
) -> Response:
    """Synthesizes Marathi, Hindi, or English speech audio (MP3) for CropGuard Saathi."""
    chunks = _chunk_text(text.strip(), max_len=180)
    audio_parts: list[bytes] = []
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            for chunk in chunks:
                res = await client.get(
                    "https://translate.googleapis.com/translate_tts",
                    params={"ie": "UTF-8", "client": "tw-ob", "tl": lang, "q": chunk},
                    headers={"User-Agent": "Mozilla/5.0"},
                )
                if res.status_code != 200 or not res.content:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail="TTS audio provider unavailable.",
                    )
                audio_parts.append(res.content)
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("TTS synthesis failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to generate speech audio.",
        ) from exc

    return Response(
        content=b"".join(audio_parts),
        media_type="audio/mpeg",
        headers={"Cache-Control": "public, max-age=3600"},
    )


@router.post("/stt")
async def speech_to_text(
    _user: Annotated[
        UserClaims,
        Depends(require_roles(UserRole.FARMER, UserRole.OFFICER, UserRole.EXPERT, UserRole.ADMIN)),
    ],
    audio: Annotated[UploadFile, File()],
    lang: Annotated[AssistantLanguage, Form()] = "mr",
) -> dict[str, str]:
    """Transcribes recorded farmer audio when OPENAI_API_KEY is configured."""
    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Server speech-to-text requires OPENAI_API_KEY when browser speech recognition is unavailable.",
        )

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio recording is empty.")
    if len(audio_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE, detail="Audio exceeds 10 MB limit.")

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                "https://api.openai.com/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {api_key}"},
                data={"model": "whisper-1", "language": lang},
                files={
                    "file": (
                        audio.filename or "voice.webm",
                        audio_bytes,
                        audio.content_type or "audio/webm",
                    )
                },
            )
            if res.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Transcription provider error ({res.status_code}).",
                )
            transcript = str(res.json().get("text", "")).strip()
            return {"transcript": transcript, "provider": "openai-whisper"}
    except HTTPException:
        raise
    except Exception as exc:
        logger.warning("STT transcription failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Unable to transcribe audio.",
        ) from exc
