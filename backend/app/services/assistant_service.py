from __future__ import annotations

import json
import os
import urllib.request
from typing import Any

from app.core.logging import get_logger
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.schemas.assistant import (
    AssistantLanguage,
    AssistantToolCall,
    AssistantTurnRequest,
    AssistantTurnResponse,
)
from app.schemas.field_case import FieldCaseCreateRequest

logger = get_logger("cropguard.assistant")

FORBIDDEN_DOSAGE_TERMS = ("ml/l", "g/l", "mancozeb", "carbendazim", "imidacloprid", "spray dose")

PROMPTS: dict[AssistantLanguage, dict[str, Any]] = {
    "mr": {
        "reply_uncertain": "मॉडेलला या फोटोबद्दल पूर्ण खात्री नाही. कृपया खालील प्रश्नांची उत्तरे द्या आणि शक्य असल्यास पानाचा जवळून व प्रकाशातील आणखी एक फोटो घ्या.",
        "reply_case_created": "तुमचा अज्ञात/तपासणी नमुना नोंदवला आहे (केस क्रमांक: {case_id}). कृषी तज्ज्ञ लवकरच तपासणी करतील.",
        "questions": [
            "हे लक्षण पानांच्या वरच्या बाजूला आहे की खालच्या बाजूला?",
            "पानांवर पिवळे डाग, काळे ठिपके, की कीटकांचा प्रादुर्भाव दिसतो?",
            "हा त्रास किती दिवसांपासून आणि किती झाडांवर आहे?",
        ],
        "guidance": "प्राथमिक सुरक्षित काळजी: रोगट पाने इतर निरोगी झाडांपासून वेगळी ठेवा, शेतात पाणी साचू देऊ नका आणि तज्ज्ञांच्या सल्ल्याशिवाय कोणतेही रासायनिक औषध फवारू नका.",
    },
    "hi": {
        "reply_uncertain": "मॉडल को इस फोटो पर पूरी तरह से भरोसा नहीं है। कृपया नीचे दिए गए प्रश्नों के उत्तर दें और हो सके तो अच्छी रोशनी में पत्ते की एक और स्पष्ट फोटो लें।",
        "reply_case_created": "आपका अज्ञात/समीक्षा मामला दर्ज कर लिया गया है (केस आईडी: {case_id})। कृषि विशेषज्ञ जल्द ही इसकी जांच करेंगे।",
        "questions": [
            "क्या यह लक्षण पत्ते के ऊपरी हिस्से में है या निचले हिस्से में?",
            "क्या पत्तों पर पीले धब्बे, काले निशान या कीट दिखाई दे रहे हैं?",
            "यह समस्या कितने दिनों से और कितने पौधों में है?",
        ],
        "guidance": "सुरक्षित प्रारंभिक देखभाल: प्रभावित पत्तों को स्वस्थ पौधों से दूर रखें, खेत में जलभराव न होने दें और विशेषज्ञ की सलाह के बिना कोई रासायनिक दवा न छिड़कें।",
    },
    "en": {
        "reply_uncertain": "The model is uncertain about this leaf or detected a disagreement. Please answer the questions below and take another clear photo in natural daylight if possible.",
        "reply_case_created": "Your unknown/review case has been logged (Case ID: {case_id}) and routed to an agriculture expert.",
        "questions": [
            "Are the symptoms on the upper or lower surface of the leaf?",
            "Do you see yellow spots, dark lesions, powdery coating, or insects?",
            "How many days ago did this start, and how many plants are affected?",
        ],
        "guidance": "Safe preliminary care: isolate heavily affected leaves if practical, avoid waterlogging, and do not apply chemical sprays until a local agriculture expert confirms the cause.",
    },
}


def sanitize_assistant_text(text: str, fallback: str) -> str:
    lowered = text.lower()
    if any(term in lowered for term in FORBIDDEN_DOSAGE_TERMS):
        return fallback
    return text


class CropGuardAssistantService:
    """Single CropGuard Assistant with validated tool calls and no unverified diagnoses/doses."""

    def __init__(self, field_cases: LocalJsonFieldCaseRepository) -> None:
        self.field_cases = field_cases

    def _maybe_call_openai(self, req: AssistantTurnRequest) -> str | None:
        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        if not api_key:
            return None

        system_prompt = (
            "You are CropGuard Assistant for Maharashtra farmers. "
            "Respond briefly in the requested language (mr, hi, or en). "
            "NEVER invent a diagnosis, NEVER prescribe pesticide names or dosages, "
            "and NEVER change ML labels. Ask symptom questions and give safe general care."
        )
        body = json.dumps(
            {
                "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {
                        "role": "user",
                        "content": (
                            f"Language={req.language}, Crop={req.crop_id}, "
                            f"Uncertain={req.is_uncertain}, Disagreement={req.disagreement_flagged}, "
                            f"FarmerNote={req.user_message}"
                        ),
                    },
                ],
                "max_tokens": 180,
                "temperature": 0.2,
            }
        ).encode("utf-8")

        request = urllib.request.Request(
            "https://api.openai.com/v1/chat/completions",
            data=body,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                return str(data["choices"][0]["message"]["content"]).strip()
        except Exception as exc:
            logger.warning("OpenAI call failed, using deterministic fallback: %s", exc)
            return None

    def handle_turn(self, req: AssistantTurnRequest, farmer_id: str) -> AssistantTurnResponse:
        pack = PROMPTS[req.language]
        tool_calls: list[AssistantToolCall] = [
            AssistantToolCall(
                tool="ask_symptom_questions",
                arguments={"questions": pack["questions"]},
            ),
            AssistantToolCall(
                tool="request_more_photos",
                arguments={"lighting": "natural_daylight", "angle": "close_up_leaf"},
            ),
        ]

        created_case_id: str | None = None
        routed = False

        should_create_case = bool(req.user_message.strip()) or req.is_uncertain or req.disagreement_flagged
        if should_create_case:
            case = self.field_cases.create(
                FieldCaseCreateRequest(
                    report_id=req.report_id,
                    crop_id=req.crop_id or "unknown",
                    district=req.district,
                    notes=req.user_message.strip() or "Triggered from CropGuard Assistant",
                    anomaly_reason=(
                        "model_disagreement"
                        if req.disagreement_flagged
                        else "uncertain_or_unknown_disease"
                    ),
                ),
                submitted_by=farmer_id,
            )
            created_case_id = case.case_id
            routed = True
            tool_calls.append(
                AssistantToolCall(
                    tool="create_unknown_case",
                    arguments={"case_id": case.case_id, "crop_id": case.crop_id},
                )
            )
            tool_calls.append(
                AssistantToolCall(
                    tool="route_to_expert",
                    arguments={"case_id": case.case_id, "priority": "normal"},
                )
            )

        base_reply = (
            pack["reply_case_created"].format(case_id=created_case_id)
            if created_case_id and req.user_message.strip()
            else pack["reply_uncertain"]
        )
        llm_reply = self._maybe_call_openai(req)
        reply = sanitize_assistant_text(llm_reply, base_reply) if llm_reply else base_reply

        return AssistantTurnResponse(
            language=req.language,
            reply=reply,
            follow_up_questions=pack["questions"],
            request_more_photos=True,
            safe_preliminary_guidance=pack["guidance"],
            tool_calls=tool_calls,
            created_case_id=created_case_id,
            routed_to_expert=routed,
            ml_labels_preserved=True,
        )
