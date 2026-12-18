from __future__ import annotations

from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from PIL import Image
from torchvision import transforms

from ml.train_mobilenetv3 import (
    IMAGENET_MEAN,
    IMAGENET_STD,
    build_backbone,
    compute_classification_metrics,
    compute_ece,
    discover_and_deduplicate,
    fit_temperature,
    split_by_group,
)


def _write_img(path: Path, color: tuple[int, int, int]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.new("RGB", (64, 64), color=color).save(path, format="PNG")


def test_discover_deduplicates_exact_hashes_and_prevents_group_leakage(tmp_path: Path) -> None:
    classes_path = Path(__file__).resolve().parent / "classes.json"
    c0 = tmp_path / "Tomato_Early_blight"
    _write_img(c0 / "plant1___orig.png", (10, 20, 30))
    _write_img(c0 / "plant1___aug1.png", (10, 20, 30))  # exact duplicate -> skipped
    _write_img(c0 / "plant1___aug2.png", (11, 20, 30))  # same group plant1
    _write_img(c0 / "plant2.png", (40, 50, 60))
    _write_img(c0 / "plant3.png", (70, 80, 90))
    _write_img(c0 / "plant4.png", (100, 110, 120))

    samples, stats = discover_and_deduplicate(tmp_path, classes_path)
    assert stats["duplicates_skipped"] == 1
    assert len(samples) == 5

    train, val, test = split_by_group(samples, seed=42)
    train_groups = {s.group_key for s in train}
    val_groups = {s.group_key for s in val}
    test_groups = {s.group_key for s in test}
    assert train_groups.isdisjoint(val_groups)
    assert train_groups.isdisjoint(test_groups)
    assert val_groups.isdisjoint(test_groups)


def test_metrics_and_temperature_calibration() -> None:
    y_true = np.array([0, 1, 2, 0])
    y_pred = np.array([0, 1, 1, 0])
    metrics = compute_classification_metrics(y_true, y_pred, num_classes=3)
    assert metrics["accuracy"] == 0.75
    assert 0.0 < float(metrics["macro_f1"]) < 1.0

    logits = torch.tensor([[4.0, 1.0, 0.0], [0.5, 3.0, 0.5], [0.2, 0.2, 2.5]], dtype=torch.float32)
    labels = torch.tensor([0, 1, 2], dtype=torch.long)
    temp = fit_temperature(logits, labels)
    assert temp >= 0.05

    ece = compute_ece(logits.numpy(), labels.numpy(), n_bins=5)
    assert 0.0 <= ece <= 1.0


def test_pytorch_and_onnx_prediction_parity() -> None:
    root = Path(__file__).resolve().parents[1]
    ckpt = root / "ml" / "artifacts_8crops_small" / "mobilenet_v3_small_best.pt"
    onnx_path = root / "frontend" / "public" / "models" / "mobilenetv3_plantvillage_int8.onnx"
    smoke_dir = root / "ml" / "data_8crops" / "Tomato_Early_blight"
    if not (ckpt.exists() and onnx_path.exists() and smoke_dir.exists()):
        return

    model = build_backbone("mobilenet_v3_small", 44)
    model.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=True))
    model.eval()

    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    tf = transforms.Compose(
        [
            transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BILINEAR),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )

    imgs = sorted(smoke_dir.rglob("*.JPG"))[:10]
    assert len(imgs) == 10
    for img_path in imgs:
        with Image.open(img_path) as im:
            x = tf(im.convert("RGB")).unsqueeze(0)
        with torch.no_grad():
            pt_logits = model(x).numpy()[0]
        ort_logits = sess.run(None, {"input": x.numpy()})[0][0]

        assert int(pt_logits.argmax()) == int(ort_logits.argmax())
        assert float(np.max(np.abs(pt_logits - ort_logits))) <= 1e-3
