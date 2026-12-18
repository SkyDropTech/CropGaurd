from __future__ import annotations

import json
import os
import re
import urllib.request
from datetime import datetime, timezone
from typing import Any

from app.core.logging import get_logger
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.schemas.assistant import (
    AssistantLanguage,
    AssistantToolCall,
    AssistantTurnRequest,
    AssistantTurnResponse,
)
from app.schemas.field_case import (
    ConversationTurn,
    EnvironmentalConditions,
    FieldCaseCreateRequest,
    FieldCaseUpdateRequest,
    ReviewPriority,
    TreatmentHistory,
)

logger = get_logger("cropguard.assistant")

FORBIDDEN_DOSAGE_TERMS = (
    "ml/l",
    "g/l",
    "mg/l",
    "mancozeb",
    "carbendazim",
    "imidacloprid",
    "chlorpyrifos",
    "copper oxychloride",
    "spray dose",
)

SKIP_PHRASES = (
    "skip",
    "don't know",
    "dont know",
    "not sure",
    "no idea",
    "unknown",
    "माहित नाही",
    "माहीत नाही",
    "सांगता येत नाही",
    "पुढे जा",
    "पता नहीं",
    "मालूम नहीं",
    "आगे बढ़ें",
)

PROMPTS: dict[AssistantLanguage, dict[str, Any]] = {
    "mr": {
        "reply_uncertain": "मॉडेलला या पिकाच्या लक्षणांची पूर्ण खात्री नाही. कृषी तज्ज्ञांना अचूक तपासणी करता यावी म्हणून कृपया काही छोटे प्रश्न व अधिक फोटो द्या.",
        "reply_case_created": "तपासणी केस नोंदवली आहे (केस क्रमांक: {case_id}). तुमची माहिती व फोटो कृषी अधिकाऱ्यांच्या रिव्ह्यू क्यूमध्ये पाठवले आहेत.",
        "reply_clarify": "कृपया थोडे अधिक स्पष्ट सांगा जेणेकरून तज्ज्ञांना अचूक माहिती मिळेल:",
        "guidance": "प्राथमिक सुरक्षित काळजी: रोगट पाने इतर निरोगी झाडांपासून वेगळी ठेवा, शेतात पाणी साचू देऊ नका आणि तज्ज्ञांच्या सल्ल्याशिवाय कोणतेही रासायनिक औषध फवारू नका.",
        "fallback_questions": [
            "हे लक्षण पानांच्या वरच्या बाजूला आहे की खालच्या बाजूला?",
            "पानांवर पिवळे डाग, काळे ठिपके, की कीटकांचा प्रादुर्भाव दिसतो?",
            "हा त्रास किती दिवसांपासून आणि किती झाडांवर आहे?",
        ],
    },
    "hi": {
        "reply_uncertain": "मॉडल को इस फसल की स्थिति पर पूरी तरह भरोसा नहीं है। कृषि विशेषज्ञ सही जांच कर सकें, इसके लिए कृपया कुछ छोटे सवालों के जवाब और अतिरिक्त फोटो दें।",
        "reply_case_created": "जांच केस दर्ज कर लिया गया है (केस आईडी: {case_id})। आपकी जानकारी और फोटो कृषि अधिकारी की समीक्षा कतार में भेज दिए गए हैं।",
        "reply_clarify": "कृपया थोड़ा और स्पष्ट बताएं ताकि विशेषज्ञ को सही जानकारी मिल सके:",
        "guidance": "सुरक्षित प्रारंभिक देखभाल: प्रभावित पत्तों को स्वस्थ पौधों से दूर रखें, खेत में जलभराव न होने दें और विशेषज्ञ की सलाह के बिना कोई रासायनिक दवा न छिड़कें।",
        "fallback_questions": [
            "क्या यह लक्षण पत्ते के ऊपरी हिस्से में है या निचले हिस्से में?",
            "क्या पत्तों पर पीले धब्बे, काले निशान या कीट दिखाई दे रहे हैं?",
            "यह समस्या कितने दिनों से और कितने पौधों में है?",
        ],
    },
    "en": {
        "reply_uncertain": "I couldn't confidently identify the condition affecting your crop. I would like to ask you a few questions and collect additional photographs so an agricultural expert can examine it.",
        "reply_case_created": "Your anomaly investigation case is ready (Case ID: {case_id}) and has been sent to the Officer Review Queue.",
        "reply_clarify": "Could you share a little more detail so the expert can understand this clearly?",
        "guidance": "Safe preliminary care: keep affected leaves away from healthy plants, avoid waterlogging, and do not apply chemical sprays until a local agriculture expert confirms the cause.",
        "fallback_questions": [
            "Are the symptoms on the upper or lower surface of the leaf?",
            "Do you see yellow spots, dark lesions, powdery coating, or insects?",
            "How many days ago did this start, and how many plants are affected?",
        ],
    },
}

TOPIC_QUESTIONS: dict[str, dict[AssistantLanguage, dict[str, Any]]] = {
    "crop_name": {
        "en": {
            "q": "Which crop is affected?",
            "quick": ["Tomato", "Potato", "Banana", "Soybean", "Cotton", "Onion", "Sugarcane", "Pomegranate"],
        },
        "hi": {
            "q": "कौन सी फसल प्रभावित है?",
            "quick": ["टमाटर", "आलू", "केला", "सोयाबीन", "कपास", "प्याज", "गन्ना", "अनार"],
        },
        "mr": {
            "q": "कोणत्या पिकावर हा त्रास दिसत आहे?",
            "quick": ["टोमॅटो", "बटाटा", "केळी", "सोयाबीन", "कापूस", "कांदा", "ऊस", "डाळिंब"],
        },
    },
    "symptoms_summary": {
        "en": {
            "q": "What changes have you observed on the leaves or plant (for example: yellow/brown/black patches, curling, drying, holes, or wilting)?",
            "quick": ["Yellow patches", "Brown/black spots", "Leaves curling or drying", "Holes or insect damage"],
        },
        "hi": {
            "q": "आपने पत्तों या पौधे पर क्या बदलाव देखे हैं (जैसे पीले/भूरे/काले धब्बे, पत्ते मुड़ना, सूखना, छेद या मुरझाना)?",
            "quick": ["पीले धब्बे", "भूरे/काले निशान", "पत्ते मुड़ना या सूखना", "छेद या कीट क्षति"],
        },
        "mr": {
            "q": "पानांवर किंवा झाडावर कोणते बदल दिसत आहेत (उदा. पिवळे/तपकिरी/काळे डाग, पाने वळणे, वाळणे, छिद्रे किंवा कोमेजणे)?",
            "quick": ["पिवळे डाग", "तपकिरी/काळे ठिपके", "पाने वळणे किंवा वाळणे", "छिद्रे किंवा कीड"],
        },
    },
    "symptom_location": {
        "en": {
            "q": "Are these patches or symptoms appearing on the edges of the leaves, throughout the leaf, or mostly on new/old leaves?",
            "quick": ["Mostly around the edges", "Throughout the leaf", "Underside of leaves", "New leaves", "Old leaves"],
        },
        "hi": {
            "q": "क्या ये धब्बे या लक्षण पत्तों के किनारों पर हैं, पूरे पत्ते पर हैं, या नई/पुरानी पत्तियों पर दिख रहे हैं?",
            "quick": ["मुख्यतः किनारों पर", "पूरे पत्ते पर", "पत्ते के निचले हिस्से में", "नई पत्तियों पर", "पुरानी पत्तियों पर"],
        },
        "mr": {
            "q": "हे डाग किंवा लक्षणे पानांच्या कडांवर आहेत, संपूर्ण पानावर आहेत, की नवीन/जुन्या पानांवर जास्त दिसतात?",
            "quick": ["मुख्यतः कडांवर", "संपूर्ण पानावर", "पानांच्या खालच्या बाजूला", "नवीन पानांवर", "जुन्या पानांवर"],
        },
    },
    "symptom_progression": {
        "en": {
            "q": "Is the entire leaf drying or wilting, or are only the spots/edges changing colour and spreading?",
            "quick": ["The edges are drying", "Entire leaf is drying", "Only colour is changing", "Spreading to other leaves"],
        },
        "hi": {
            "q": "क्या पूरा पत्ता सूख या मुरझा रहा है, या केवल किनारे/धब्बे रंग बदल रहे हैं और फैल रहे हैं?",
            "quick": ["किनारे सूख रहे हैं", "पूरा पत्ता सूख रहा है", "सिर्फ रंग बदल रहा है", "अन्य पत्तों में फैल रहा है"],
        },
        "mr": {
            "q": "संपूर्ण पान वाळत/कोमेजत आहे का, की फक्त कडा किंवा डागांचा रंग बदलून पुढे पसरत आहे?",
            "quick": ["कडा वाळत आहेत", "संपूर्ण पान वाळत आहे", "फक्त रंग बदलला आहे", "इतर पानांवर पसरत आहे"],
        },
    },
    "affected_plants_count": {
        "en": {
            "q": "Approximately how many {crop} plants are showing these symptoms?",
            "quick": ["1–5 plants", "Around 10–20 plants", "More than 25 plants", "Almost whole plot"],
        },
        "hi": {
            "q": "लगभग कितने {crop} पौधों में ये लक्षण दिखाई दे रहे हैं?",
            "quick": ["1–5 पौधे", "लगभग 10–20 पौधे", "25 से अधिक पौधे", "लगभग पूरा खेत"],
        },
        "mr": {
            "q": "अंदाजे किती {crop} झाडांवर ही लक्षणे दिसत आहेत?",
            "quick": ["१–५ झाडे", "सुमारे १०–२० झाडे", "२५ पेक्षा जास्त झाडे", "जवळजवळ संपूर्ण शेत"],
        },
    },
    "field_spread": {
        "en": {
            "q": "Are the affected plants close to each other in one section, or scattered across the entire field?",
            "quick": ["One section / patch", "Scattered in spots", "Entire field", "Near field border"],
        },
        "hi": {
            "q": "क्या प्रभावित पौधे खेत के एक हिस्से में पास-पास हैं या पूरे खेत में फैले हुए हैं?",
            "quick": ["एक हिस्से में पास-पास", "जगह-जगह बिखरे हुए", "पूरे खेत में", "खेत के किनारे"],
        },
        "mr": {
            "q": "बाधित झाडे शेतातील एकाच भागात जवळजवळ आहेत का संपूर्ण शेतात विखुरलेली आहेत?",
            "quick": ["एकाच भागात जवळजवळ", "ठिकठिकाणी विखुरलेली", "संपूर्ण शेतात", "बांधाजवळ"],
        },
    },
    "symptom_timeline": {
        "en": {
            "q": "When did you first notice these symptoms, and did they appear suddenly or gradually?",
            "quick": ["2–3 days ago (suddenly)", "About 1 week ago (gradually)", "More than 2 weeks ago", "Getting worse daily"],
        },
        "hi": {
            "q": "आपने ये लक्षण सबसे पहले कब देखे, और क्या ये अचानक दिखे या धीरे-धीरे बढ़े?",
            "quick": ["2–3 दिन पहले (अचानक)", "लगभग 1 सप्ताह पहले (धीरे-धीरे)", "2 सप्ताह से अधिक", "रोज़ बढ़ रहे हैं"],
        },
        "mr": {
            "q": "ही लक्षणे सर्वप्रथम कधी दिसली आणि ती अचानक आली की हळूहळू वाढली?",
            "quick": ["२–३ दिवसांपूर्वी (अचानक)", "सुमारे १ आठवड्यापूर्वी (हळूहळू)", "२ आठवड्यांपेक्षा जास्त", "दररोज वाढत आहेत"],
        },
    },
    "growth_stage": {
        "en": {
            "q": "What is the current growth stage of the crop (and variety or planting date, if you know)?",
            "quick": ["Seedling / vegetative", "Flowering", "Fruiting / pod stage", "Harvesting stage"],
        },
        "hi": {
            "q": "फसल अभी किस अवस्था में है (और यदि पता हो तो किस्म या बुवाई का समय बताएं)?",
            "quick": ["शुरुआती / वानस्पतिक अवस्था", "फूल आने की अवस्था", "फल / फली अवस्था", "कटाई के करीब"],
        },
        "mr": {
            "q": "पीक सध्या कोणत्या अवस्थेत आहे (आणि माहित असल्यास जात किंवा लागवडीचा काळ सांगा)?",
            "quick": ["रोप / वाढीची अवस्था", "फुलोरा अवस्था", "फळ / शेंगा धरण्याची अवस्था", "काढणीची अवस्था"],
        },
    },
    "environmental_conditions": {
        "en": {
            "q": "Has there been recent rainfall or unusual weather, and how often are you irrigating?",
            "quick": ["Heavy rain recently", "Dry / hot weather", "Irrigating every 3–4 days", "High humidity / cloudy"],
        },
        "hi": {
            "q": "क्या हाल में बारिश या असामान्य मौसम रहा है, और आप सिंचाई कितनी बार कर रहे हैं?",
            "quick": ["हाल में तेज बारिश", "सूखा / गर्म मौसम", "हर 3–4 दिन में सिंचाई", "अधिक नमी / बादल"],
        },
        "mr": {
            "q": "अलीकडे पाऊस किंवा हवामानात बदल झाला आहे का, आणि तुम्ही पाणी किती दिवसांनी देता?",
            "quick": ["अलीकडे जोरदार पाऊस", "कोरडे / उष्ण हवामान", "दर ३–४ दिवसांनी पाणी", "जास्त आर्द्रता / ढगाळ"],
        },
    },
    "treatment_history": {
        "en": {
            "q": "Have you recently applied any fertilizer, spray, or treatment? If yes, did the crop improve or worsen?",
            "quick": ["No treatment yet", "Applied fertilizer recently", "Sprayed but no improvement", "Condition worsened after spray"],
        },
        "hi": {
            "q": "क्या आपने हाल में कोई खाद, छिड़काव या उपचार किया है? यदि हाँ, तो क्या सुधार हुआ या स्थिति बिगड़ी?",
            "quick": ["अभी कोई उपचार नहीं", "हाल में खाद डाली", "छिड़काव किया पर सुधार नहीं", "छिड़काव के बाद स्थिति बिगड़ी"],
        },
        "mr": {
            "q": "तुम्ही अलीकडे कोणतेही खत, फवारणी किंवा उपाय केले आहेत का? असल्यास, त्यामुळे फरक पडला का?",
            "quick": ["अजून कोणताही उपाय नाही", "अलीकडे खत दिले", "फवारणी केली पण फरक नाही", "फवारणीनंतर त्रास वाढला"],
        },
    },
    "request_photos": {
        "en": {
            "q": "Thank you. Please upload a close-up photograph of an affected leaf and another photograph showing the entire plant (or field spread) if possible, then submit the investigation.",
            "quick": ["Ready to submit investigation"],
        },
        "hi": {
            "q": "धन्यवाद। कृपया संभव हो तो प्रभावित पत्ते की नज़दीकी फोटो और पूरे पौधे की एक और फोटो अपलोड करें, फिर जांच केस सबमिट करें।",
            "quick": ["जांच केस सबमिट करें"],
        },
        "mr": {
            "q": "धन्यवाद. शक्य असल्यास बाधित पानाचा जवळून फोटो आणि संपूर्ण झाडाचा आणखी एक फोटो अपलोड करा, त्यानंतर तपासणी केस सबमिट करा.",
            "quick": ["तपासणी केस सबमिट करा"],
        },
    },
}

CORE_TOPICS_ORDER = [
    "crop_name",
    "symptoms_summary",
    "symptom_location",
    "symptom_progression",
    "affected_plants_count",
    "field_spread",
    "symptom_timeline",
    "growth_stage",
    "environmental_conditions",
    "treatment_history",
]

ALL_PHOTO_PURPOSES = [
    "close_up_leaf",
    "entire_plant",
    "leaf_underside",
    "another_plant",
    "field_distribution",
]


def sanitize_assistant_text(text: str, fallback: str) -> str:
    lowered = text.lower()
    if any(term in lowered for term in FORBIDDEN_DOSAGE_TERMS):
        return fallback
    return text


def _is_skip_message(msg: str) -> bool:
    lowered = msg.strip().lower()
    if not lowered:
        return False
    return any(phrase in lowered for phrase in SKIP_PHRASES)


def _is_too_ambiguous(msg: str) -> bool:
    cleaned = re.sub(r"[^\w\s\u0900-\u097F]", "", msg).strip().lower()
    return cleaned in {"yes", "no", "ok", "okay", "hmm", "leaves", "leaf", "plant", "problem", "हो", "नाही", "हाँ", "नहीं"}


def _extract_slots_from_message(
    message: str,
    current_topic: str | None,
    slots: dict[str, Any],
) -> dict[str, Any]:
    """Deterministic multilingual slot extraction from natural-language farmer replies."""
    updated = dict(slots)
    text = message.strip()
    if not text:
        return updated

    lowered = text.lower()

    # 1. Assign direct answer to current_topic if meaningful
    if current_topic and not _is_too_ambiguous(text) and not _is_skip_message(text):
        if current_topic == "symptoms_summary":
            existing = updated.get("symptoms_list", [])
            if text not in existing:
                updated["symptoms_list"] = [*existing, text]
            updated["symptoms_summary"] = text
        elif current_topic == "symptom_location":
            updated["symptom_location"] = text
        elif current_topic == "symptom_progression":
            updated["symptom_progression"] = text
        elif current_topic == "affected_plants_count":
            updated["affected_plants_count"] = text
        elif current_topic == "field_spread":
            updated["field_spread"] = text
        elif current_topic == "symptom_timeline":
            updated["symptom_timeline"] = text
        elif current_topic == "growth_stage":
            updated["growth_stage"] = text
        elif current_topic == "environmental_conditions":
            updated["environmental_conditions_note"] = text
        elif current_topic == "treatment_history":
            updated["treatment_history_note"] = text
        elif current_topic == "crop_name":
            updated["crop_name"] = text

    # 2. Opportunistic multi-slot extraction so we never re-ask already-provided info
    symptom_keywords = (
        "yellow", "brown", "black", "white", "spot", "patch", "curl", "dry", "wilt",
        "hole", "powder", "rust", "rot", "insect", "pest", "lesion",
        "पिवळे", "तपकिरी", "काळे", "डाग", "ठिपके", "वाळ", "वळ", "कोमेज", "छिद्र", "कीड",
        "पीले", "भूरे", "काले", "धब्बे", "सूख", "मुड़", "मुरझा", "छेद", "कीट",
    )
    if any(kw in lowered for kw in symptom_keywords) and not updated.get("symptoms_summary"):
        updated["symptoms_summary"] = text
        existing = updated.get("symptoms_list", [])
        if text not in existing:
            updated["symptoms_list"] = [*existing, text]

    location_keywords = (
        "edge", "edges", "margin", "tip", "throughout", "whole leaf", "entire leaf",
        "underside", "upper", "lower", "new leaf", "new leaves", "old leaf", "old leaves",
        "कड", "संपूर्ण पान", "खालच्या", "वरच्या", "नवीन पान", "जुन्या पान",
        "किनार", "पूरे पत्ते", "निचले", "ऊपरी", "नई पत्ति", "पुरानी पत्ति",
    )
    if any(kw in lowered for kw in location_keywords) and not updated.get("symptom_location"):
        updated["symptom_location"] = text

    progression_keywords = (
        "drying", "dry", "wilting", "wilt", "spreading", "worse", "only colour", "only color",
        "वाळत", "कोमेज", "पसरत", "रंग बदल",
        "सूख", "मुरझा", "फैल", "रंग बदल",
    )
    if any(kw in lowered for kw in progression_keywords) and not updated.get("symptom_progression"):
        if current_topic != "symptom_location":
            updated["symptom_progression"] = text

    plant_count_match = re.search(
        r"\b(\d+\s*(?:to|-|–)?\s*\d*\s*(?:plants?|झाडे|झाडांवर|पौधे|पौधों))\b",
        lowered,
    )
    if plant_count_match and not updated.get("affected_plants_count"):
        updated["affected_plants_count"] = plant_count_match.group(1)
    elif current_topic == "affected_plants_count" and re.search(r"\d+", lowered):
        updated["affected_plants_count"] = text

    spread_keywords = ("one section", "patch", "scattered", "entire field", "whole field", "border", "एकाच भागात", "विखुर", "संपूर्ण शेत", "एक हिस्से", "बिखरे", "पूरे खेत")
    if any(kw in lowered for kw in spread_keywords) and not updated.get("field_spread"):
        updated["field_spread"] = text

    timeline_keywords = ("day", "days", "week", "weeks", "month", "yesterday", "sudden", "gradual", "दिवस", "आठवड", "अचानक", "हळूहळू", "दिन", "सप्ताह", "अचानक", "धीरे")
    if any(kw in lowered for kw in timeline_keywords) and not updated.get("symptom_timeline"):
        updated["symptom_timeline"] = text

    env_keywords = ("rain", "rainfall", "irrigat", "water", "humid", "cloud", "heat", "dry weather", "पाऊस", "पाणी", "हवामान", "बारिश", "सिंचाई", "मौसम")
    if any(kw in lowered for kw in env_keywords) and not updated.get("environmental_conditions_note"):
        updated["environmental_conditions_note"] = text

    treatment_keywords = ("fertilizer", "spray", "pesticide", "fungicide", "neem", "no treatment", "खत", "फवारणी", "औषध", "उपाय", "खाद", "छिड़काव", "उपचार")
    if any(kw in lowered for kw in treatment_keywords) and not updated.get("treatment_history_note"):
        updated["treatment_history_note"] = text

    return updated


def _compute_priority(slots: dict[str, Any], disagreement_flagged: bool) -> ReviewPriority:
    if disagreement_flagged:
        return "high"
    spread = str(slots.get("field_spread", "")).lower()
    count_str = str(slots.get("affected_plants_count", "")).lower()
    timeline = str(slots.get("symptom_timeline", "")).lower()
    if any(k in spread for k in ("entire", "whole", "संपूर्ण", "पूरे")):
        return "high"
    if any(k in timeline for k in ("sudden", "worse", "अचानक", "वाढत")):
        return "high"
    nums = [int(n) for n in re.findall(r"\d+", count_str)]
    if any(n >= 20 for n in nums):
        return "high"
    return "normal"


def _recommended_photos(slots: dict[str, Any], uploaded: list[str]) -> list[str]:
    uploaded_set = set(uploaded)
    recs: list[str] = []
    if "close_up_leaf" not in uploaded_set:
        recs.append("close_up_leaf")
    if "entire_plant" not in uploaded_set:
        recs.append("entire_plant")
    if "leaf_underside" not in uploaded_set and any(
        k in str(slots.get("symptoms_summary", "")).lower()
        for k in ("spot", "powder", "insect", "डाग", "कीड", "धब्बे", "कीट")
    ):
        recs.append("leaf_underside")
    if "field_distribution" not in uploaded_set and slots.get("field_spread"):
        recs.append("field_distribution")
    return recs[:3] or [p for p in ALL_PHOTO_PURPOSES if p not in uploaded_set][:2]


def _build_ai_summary(crop: str, slots: dict[str, Any], missing: list[str], is_uncertain: bool, disagreement: bool) -> str:
    parts = [f"Crop: {crop}."]
    if is_uncertain or disagreement:
        reason = "model disagreement between mobile and cloud models" if disagreement else "low model confidence / unfamiliar condition"
        parts.append(f"Triggered due to {reason}.")
    if slots.get("symptoms_summary"):
        parts.append(f"Reported symptoms: {slots['symptoms_summary']}.")
    if slots.get("symptom_location"):
        parts.append(f"Location on plant/leaf: {slots['symptom_location']}.")
    if slots.get("symptom_progression"):
        parts.append(f"Progression: {slots['symptom_progression']}.")
    if slots.get("affected_plants_count") or slots.get("field_spread"):
        parts.append(
            f"Spread: {slots.get('affected_plants_count') or 'unspecified count'}, "
            f"{slots.get('field_spread') or 'unspecified pattern'}."
        )
    if slots.get("symptom_timeline"):
        parts.append(f"Timeline: {slots['symptom_timeline']}.")
    if slots.get("environmental_conditions_note"):
        parts.append(f"Environment: {slots['environmental_conditions_note']}.")
    if slots.get("treatment_history_note"):
        parts.append(f"Treatment history: {slots['treatment_history_note']}.")
    if missing:
        parts.append(f"Unavailable / skipped fields: {', '.join(missing)}.")
    return " ".join(parts)


class CropGuardAssistantService:
    """Adaptive CropGuard Anomaly Investigation Assistant with validated tool calls."""

    def __init__(self, field_cases: LocalJsonFieldCaseRepository) -> None:
        self.field_cases = field_cases

    def _maybe_call_openai_phrase(
        self,
        req: AssistantTurnRequest,
        next_question: str,
        slots: dict[str, Any],
    ) -> str | None:
        api_key = os.getenv("OPENAI_API_KEY", "").strip()
        if not api_key:
            return None

        system_prompt = (
            "You are CropGuard Assistant for Maharashtra farmers. "
            "Respond warmly and concisely in the requested language (mr, hi, or en). "
            "Acknowledge what the farmer just shared and ask ONLY the provided next question. "
            "NEVER invent a diagnosis, NEVER prescribe pesticide names or dosages, "
            "and NEVER change ML labels."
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
                            f"FarmerMessage={req.user_message}, "
                            f"CollectedSlots={json.dumps(slots, ensure_ascii=False)}, "
                            f"NextQuestion={next_question}"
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

    def _select_next_topic(
        self,
        slots: dict[str, Any],
        asked_topics: list[str],
        skipped_topics: list[str],
        uploaded_images: list[str],
    ) -> str | None:
        done = set(asked_topics) | set(skipped_topics)
        for topic in CORE_TOPICS_ORDER:
            if topic == "crop_name" and slots.get("crop_name"):
                continue
            if topic == "symptom_location" and not slots.get("symptoms_summary"):
                continue
            if topic == "symptom_progression" and not slots.get("symptom_location"):
                continue
            if topic in slots and slots[topic]:
                continue
            if topic == "environmental_conditions" and slots.get("environmental_conditions_note"):
                continue
            if topic == "treatment_history" and slots.get("treatment_history_note"):
                continue
            if topic not in done:
                return topic

        if len(uploaded_images) < 2 and "request_photos" not in done:
            return "request_photos"
        return None

    def handle_turn(self, req: AssistantTurnRequest, farmer_id: str) -> AssistantTurnResponse:
        pack = PROMPTS[req.language]
        slots = dict(req.collected_slots)
        if req.crop_id and req.crop_id.lower() not in {"unknown", "other", ""}:
            slots.setdefault("crop_name", req.crop_id)

        asked_topics = list(req.asked_topics)
        skipped_topics = list(req.skipped_topics)
        history = list(req.conversation_history)
        now = datetime.now(timezone.utc).isoformat()

        # Record farmer message or skip
        if req.skip_current_question and req.current_topic:
            if req.current_topic not in skipped_topics:
                skipped_topics.append(req.current_topic)
            history.append(
                ConversationTurn(
                    role="farmer",
                    text="(Skipped / Don't know)",
                    timestamp=now,
                    topic=req.current_topic,
                    skipped=True,
                )
            )
        elif req.user_message.strip():
            if _is_skip_message(req.user_message) and req.current_topic:
                if req.current_topic not in skipped_topics:
                    skipped_topics.append(req.current_topic)
                history.append(
                    ConversationTurn(
                        role="farmer",
                        text=req.user_message.strip(),
                        timestamp=now,
                        topic=req.current_topic,
                        skipped=True,
                    )
                )
            else:
                slots = _extract_slots_from_message(req.user_message, req.current_topic, slots)
                history.append(
                    ConversationTurn(
                        role="farmer",
                        text=req.user_message.strip(),
                        timestamp=now,
                        topic=req.current_topic,
                        skipped=False,
                    )
                )

        needs_clarification = (
            bool(req.user_message.strip())
            and _is_too_ambiguous(req.user_message)
            and not req.skip_current_question
            and bool(req.current_topic)
        )

        next_topic: str | None = None
        if req.finalize_investigation:
            next_topic = None
        elif needs_clarification and req.current_topic:
            next_topic = req.current_topic
        else:
            next_topic = self._select_next_topic(
                slots,
                asked_topics,
                skipped_topics,
                req.uploaded_image_purposes,
            )

        if next_topic and next_topic not in asked_topics:
            asked_topics.append(next_topic)

        crop_label = str(slots.get("crop_name") or req.crop_id or "crop")
        quick_replies: list[str] = []
        follow_up_questions: list[str] = []

        if next_topic and next_topic in TOPIC_QUESTIONS:
            q_entry = TOPIC_QUESTIONS[next_topic][req.language]
            q_text = q_entry["q"].format(crop=crop_label)
            quick_replies = list(q_entry["quick"])
            remaining_questions = [q_text]
            for candidate in CORE_TOPICS_ORDER:
                if candidate != next_topic and candidate not in asked_topics and candidate in TOPIC_QUESTIONS:
                    remaining_questions.append(
                        TOPIC_QUESTIONS[candidate][req.language]["q"].format(crop=crop_label)
                    )
                if len(remaining_questions) >= 3:
                    break
            for fb in pack["fallback_questions"]:
                if len(remaining_questions) >= 3:
                    break
                if fb not in remaining_questions:
                    remaining_questions.append(fb)
            follow_up_questions = remaining_questions
            base_reply = f"{pack['reply_clarify']} {q_text}" if needs_clarification else q_text
            if not req.user_message.strip() and not req.case_id:
                base_reply = f"{pack['reply_uncertain']} {q_text}"
        else:
            follow_up_questions = pack["fallback_questions"]
            base_reply = pack["reply_uncertain"]

        missing_info = [
            topic
            for topic in CORE_TOPICS_ORDER
            if not slots.get(topic)
            and not (topic == "environmental_conditions" and slots.get("environmental_conditions_note"))
            and not (topic == "treatment_history" and slots.get("treatment_history_note"))
        ]

        answered_count = len(CORE_TOPICS_ORDER) - len(missing_info)
        investigation_complete = bool(req.finalize_investigation) or (
            next_topic is None and answered_count >= 3
        )
        inv_status = (
            "Awaiting Officer Review"
            if investigation_complete
            else "Information Collection In Progress"
        )
        priority = _compute_priority(slots, req.disagreement_flagged)
        ai_summary = _build_ai_summary(
            crop_label,
            slots,
            missing_info,
            req.is_uncertain,
            req.disagreement_flagged,
        )

        # Persist or update linked FieldCaseRecord
        case_id = req.case_id
        routed = False
        should_create_or_update = (
            bool(case_id)
            or bool(req.user_message.strip())
            or req.is_uncertain
            or req.disagreement_flagged
            or req.finalize_investigation
        )

        history.append(
            ConversationTurn(
                role="assistant",
                text=base_reply,
                timestamp=now,
                topic=next_topic,
            )
        )

        env_conditions = (
            EnvironmentalConditions(
                recent_rainfall=slots.get("environmental_conditions_note"),
                irrigation_frequency=slots.get("irrigation_frequency"),
            )
            if slots.get("environmental_conditions_note") or slots.get("irrigation_frequency")
            else None
        )
        treatment_hist = (
            TreatmentHistory(tried_treatment=slots.get("treatment_history_note"))
            if slots.get("treatment_history_note")
            else None
        )

        if should_create_or_update:
            if case_id:
                updated_case = self.field_cases.update(
                    case_id,
                    FieldCaseUpdateRequest(
                        crop_id=crop_label,
                        crop_variety=slots.get("crop_variety"),
                        growth_stage=slots.get("growth_stage"),
                        planting_date=slots.get("planting_date"),
                        district=req.district,
                        taluka=req.taluka,
                        village=req.village,
                        coordinates=req.coordinates,
                        notes=slots.get("symptoms_summary") or req.user_message.strip() or None,
                        symptoms=slots.get("symptoms_list", []),
                        affected_plants_count=slots.get("affected_plants_count"),
                        field_spread=slots.get("field_spread"),
                        symptom_timeline=slots.get("symptom_timeline"),
                        environmental_conditions=env_conditions,
                        treatment_history=treatment_hist,
                        conversation_history=history,
                        structured_answers=slots,
                        missing_information=missing_info,
                        ai_summary=ai_summary,
                        investigation_status=inv_status,
                        priority=priority,
                    ),
                )
                case_id = updated_case.case_id
            else:
                created_case = self.field_cases.create(
                    FieldCaseCreateRequest(
                        idempotency_key=req.idempotency_key,
                        report_id=req.report_id,
                        crop_id=crop_label,
                        crop_variety=slots.get("crop_variety"),
                        growth_stage=slots.get("growth_stage"),
                        planting_date=slots.get("planting_date"),
                        district=req.district,
                        taluka=req.taluka,
                        village=req.village,
                        coordinates=req.coordinates,
                        notes=slots.get("symptoms_summary")
                        or req.user_message.strip()
                        or "Triggered from CropGuard Assistant",
                        anomaly_reason=(
                            "model_disagreement"
                            if req.disagreement_flagged
                            else "uncertain_or_unknown_disease"
                        ),
                        ai_analysis=req.ai_analysis,
                        symptoms=slots.get("symptoms_list", []),
                        affected_plants_count=slots.get("affected_plants_count"),
                        field_spread=slots.get("field_spread"),
                        symptom_timeline=slots.get("symptom_timeline"),
                        environmental_conditions=env_conditions,
                        treatment_history=treatment_hist,
                        conversation_history=history,
                        structured_answers=slots,
                        missing_information=missing_info,
                        ai_summary=ai_summary,
                        investigation_status=inv_status,
                        priority=priority,
                    ),
                    submitted_by=farmer_id,
                )
                case_id = created_case.case_id
            routed = True

        if investigation_complete and case_id:
            base_reply = pack["reply_case_created"].format(case_id=case_id)

        llm_reply = (
            self._maybe_call_openai_phrase(req, follow_up_questions[0], slots)
            if not investigation_complete and follow_up_questions
            else None
        )
        reply = sanitize_assistant_text(llm_reply, base_reply) if llm_reply else base_reply

        recommended_photos = _recommended_photos(slots, req.uploaded_image_purposes)
        tool_calls: list[AssistantToolCall] = [
            AssistantToolCall(
                tool="ask_symptom_questions",
                arguments={"questions": follow_up_questions},
            ),
            AssistantToolCall(
                tool="request_more_photos",
                arguments={
                    "lighting": "natural_daylight",
                    "purposes": recommended_photos,
                },
            ),
        ]
        if case_id:
            tool_calls.append(
                AssistantToolCall(
                    tool="create_unknown_case",
                    arguments={"case_id": case_id, "crop_id": crop_label},
                )
            )
            tool_calls.append(
                AssistantToolCall(
                    tool="route_to_expert",
                    arguments={"case_id": case_id, "priority": priority},
                )
            )

        return AssistantTurnResponse(
            language=req.language,
            reply=reply,
            follow_up_questions=follow_up_questions,
            request_more_photos=True,
            safe_preliminary_guidance=pack["guidance"],
            tool_calls=tool_calls,
            created_case_id=case_id,
            case_id=case_id,
            routed_to_expert=routed,
            ml_labels_preserved=True,
            next_topic=next_topic,
            recommended_photo_purposes=recommended_photos,
            collected_slots=slots,
            asked_topics=asked_topics,
            skipped_topics=skipped_topics,
            missing_information=missing_info,
            investigation_status=inv_status,
            investigation_complete=investigation_complete,
            ai_summary=ai_summary,
            quick_replies=quick_replies,
        )
