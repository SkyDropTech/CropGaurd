from __future__ import annotations

import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from app.schemas.report import CloudPrediction

IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


class CloudInferenceService:
    """Independent server-side ONNX inference path."""

    def __init__(
        self,
        model_path: Path,
        classes_path: Path,
        min_confidence: float = 0.60,
        min_margin: float = 0.15,
        max_entropy: float = 0.70,
    ) -> None:
        self.model_path = model_path
        self.classes_path = classes_path
        self.min_confidence = min_confidence
        self.min_margin = min_margin
        self.max_entropy = max_entropy
        self._session = None
        self._classes: list[dict] | None = None
        self._trained_checkpoint = False
        self._temperature = 1.0
        self._model_version = "mobilenet_v3_large_cloud"

    def _load(self) -> None:
        if self._session is not None:
            return
        import onnxruntime as ort

        self._classes = json.loads(self.classes_path.read_text(encoding="utf-8"))
        meta_path = self.model_path.with_suffix(".meta.json")
        if meta_path.exists():
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            self._trained_checkpoint = bool(meta.get("trained_checkpoint", False))
            self._temperature = max(0.05, float(meta.get("temperature", 1.0)))
            self._model_version = str(meta.get("architecture", self._model_version))

        self._session = ort.InferenceSession(
            str(self.model_path),
            providers=["CPUExecutionProvider"],
        )

    def predict(self, image_bytes: bytes) -> CloudPrediction:
        self._load()
        assert self._session is not None
        assert self._classes is not None

        with Image.open(io.BytesIO(image_bytes)) as img:
            rgb = img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            arr = np.asarray(rgb, dtype=np.float32) / 255.0
            arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
            chw = np.transpose(arr, (2, 0, 1))
            tensor = np.expand_dims(chw, axis=0)

        input_name = self._session.get_inputs()[0].name
        logits = self._session.run(None, {input_name: tensor})[0][0]
        probs = _softmax(logits / self._temperature)

        sorted_indices = np.argsort(probs)[::-1]
        top1_idx = int(sorted_indices[0])
        top1_prob = float(probs[top1_idx])
        top2_prob = float(probs[int(sorted_indices[1])]) if len(probs) > 1 else 0.0
        margin = max(0.0, top1_prob - top2_prob)

        max_entropy_denom = float(np.log(len(probs))) if len(probs) > 1 else 1.0
        safe_probs = np.clip(probs, 1e-12, 1.0)
        raw_entropy = float(-np.sum(probs * np.log(safe_probs)))
        entropy = raw_entropy / max_entropy_denom if max_entropy_denom > 0 else 0.0

        is_uncertain = (
            top1_prob < self.min_confidence
            or margin < self.min_margin
            or entropy > self.max_entropy
        )
        entry = self._classes[top1_idx]

        return CloudPrediction(
            class_id="unknown" if is_uncertain else str(entry["id"]),
            crop="Uncertain" if is_uncertain else str(entry["cropEn"]),
            disease="Uncertain / Unknown" if is_uncertain else str(entry["diseaseEn"]),
            confidence=round(top1_prob * 100.0, 2),
            top1_prob=round(top1_prob, 4),
            margin=round(margin, 4),
            is_uncertain=is_uncertain,
            model_version=self._model_version,
            trained_checkpoint=self._trained_checkpoint,
        )
