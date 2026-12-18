from __future__ import annotations

import json
from functools import lru_cache

from app.core.config import load_settings

UNKNOWN_CLASS_ID = "unknown"


@lru_cache(maxsize=1)
def load_class_registry() -> dict[str, dict]:
    settings = load_settings()
    raw = json.loads(settings.classes_path.read_text(encoding="utf-8"))
    return {str(entry["id"]): entry for entry in raw}


def is_valid_class_id(class_id: str) -> bool:
    if class_id == UNKNOWN_CLASS_ID:
        return True
    return class_id in load_class_registry()


def get_disease_label_for_class_id(class_id: str) -> str | None:
    if class_id == UNKNOWN_CLASS_ID:
        return "Uncertain / Unknown condition"
    entry = load_class_registry().get(class_id)
    return str(entry["diseaseEn"]) if entry else None
