"""Evaluate an exported ONNX crop disease model on a labeled folder dataset."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)


def preprocess_image(image_path: Path) -> np.ndarray:
    with Image.open(image_path) as img:
        rgb = img.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
        arr = np.asarray(rgb, dtype=np.float32) / 255.0
        arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
        chw = np.transpose(arr, (2, 0, 1))
        return np.expand_dims(chw, axis=0)


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


def evaluate(
    model_path: Path,
    dataset_dir: Path,
    classes_path: Path,
    confidence_threshold: float = 0.60,
) -> dict[str, float | int]:
    import onnxruntime as ort

    classes = json.loads(classes_path.read_text(encoding="utf-8"))
    class_to_idx = {entry["id"]: int(entry["index"]) for entry in classes}

    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    total = 0
    correct = 0
    rejected = 0

    for class_dir in sorted(dataset_dir.iterdir()):
        if not class_dir.is_dir() or class_dir.name not in class_to_idx:
            continue
        target_idx = class_to_idx[class_dir.name]
        for img_path in class_dir.iterdir():
            if img_path.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            tensor = preprocess_image(img_path)
            logits = session.run(None, {input_name: tensor})[0][0]
            probs = softmax(logits)
            pred_idx = int(np.argmax(probs))
            top_prob = float(probs[pred_idx])
            total += 1
            if top_prob < confidence_threshold:
                rejected += 1
            elif pred_idx == target_idx:
                correct += 1

    accepted = total - rejected
    accuracy = (correct / accepted) if accepted > 0 else 0.0
    coverage = (accepted / total) if total > 0 else 0.0
    return {
        "total": total,
        "accepted": accepted,
        "rejected_uncertain": rejected,
        "correct": correct,
        "selective_accuracy": round(accuracy, 4),
        "coverage": round(coverage, 4),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate ONNX model on PlantVillage-style folders.")
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--classes", type=Path, default=Path("classes.json"))
    parser.add_argument("--threshold", type=float, default=0.60)
    args = parser.parse_args()

    results = evaluate(args.model, args.dataset, args.classes, args.threshold)
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
