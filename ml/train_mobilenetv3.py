"""Leakage-safe PyTorch training, calibration, and evaluation for CropGuard (21 classes)."""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms
from torchvision.models import (
    MobileNet_V3_Large_Weights,
    MobileNet_V3_Small_Weights,
    mobilenet_v3_large,
    mobilenet_v3_small,
)

IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


@dataclass(frozen=True)
class SampleItem:
    path: Path
    label: int
    sha256: str
    group_key: str


def set_deterministic(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def compute_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def extract_group_key(path: Path) -> str:
    """Groups augmented/variant filenames sharing a base stem to reduce split leakage."""
    stem = path.stem.lower()
    for sep in ("___", "_aug", "-aug", "_copy"):
        if sep in stem:
            return stem.split(sep, 1)[0]
    return stem


def discover_and_deduplicate(
    data_dir: Path,
    classes_path: Path,
) -> tuple[list[SampleItem], dict[str, int]]:
    classes = json.loads(classes_path.read_text(encoding="utf-8"))
    class_to_idx = {entry["id"]: int(entry["index"]) for entry in classes}

    seen_hashes: set[str] = set()
    samples: list[SampleItem] = []
    stats = {"scanned": 0, "duplicates_skipped": 0, "unreadable_skipped": 0}

    for class_dir in sorted(data_dir.iterdir()):
        if not class_dir.is_dir() or class_dir.name not in class_to_idx:
            continue
        label = class_to_idx[class_dir.name]
        for file_path in sorted(class_dir.iterdir()):
            if file_path.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            stats["scanned"] += 1
            try:
                with Image.open(file_path) as img:
                    img.verify()
            except Exception:
                stats["unreadable_skipped"] += 1
                continue

            file_hash = compute_sha256(file_path)
            if file_hash in seen_hashes:
                stats["duplicates_skipped"] += 1
                continue
            seen_hashes.add(file_hash)
            samples.append(
                SampleItem(
                    path=file_path,
                    label=label,
                    sha256=file_hash,
                    group_key=f"{label}:{extract_group_key(file_path)}",
                )
            )

    return samples, stats


def split_by_group(
    samples: list[SampleItem],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    seed: int = 42,
) -> tuple[list[SampleItem], list[SampleItem], list[SampleItem]]:
    """Deterministic group-level split so related images never cross train/val/test."""
    rng = random.Random(seed)
    by_label_groups: dict[int, dict[str, list[SampleItem]]] = {}
    for item in samples:
        by_label_groups.setdefault(item.label, {}).setdefault(item.group_key, []).append(item)

    train, val, test = [], [], []
    for _label, groups in sorted(by_label_groups.items()):
        group_keys = sorted(groups.keys())
        rng.shuffle(group_keys)
        n = len(group_keys)
        n_test = max(1 if n >= 3 else 0, round(n * test_ratio))
        n_val = max(1 if n >= 3 else 0, round(n * val_ratio))
        if n_test + n_val >= n and n >= 3:
            n_test = 1
            n_val = 1

        test_keys = set(group_keys[:n_test])
        val_keys = set(group_keys[n_test : n_test + n_val])
        for key in group_keys:
            if key in test_keys:
                test.extend(groups[key])
            elif key in val_keys:
                val.extend(groups[key])
            else:
                train.extend(groups[key])

    return train, val, test


class LeafDataset(Dataset):
    def __init__(self, samples: list[SampleItem], transform: transforms.Compose) -> None:
        self.samples = samples
        self.transform = transform

    def __len__(self) -> int:
        return len(self.samples)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        item = self.samples[idx]
        with Image.open(item.path) as img:
            rgb = img.convert("RGB")
            return self.transform(rgb), item.label


def build_transforms(train: bool) -> transforms.Compose:
    # Matches inferenceWorker/cloud_inference: direct 224x224 bilinear RGB resize.
    ops: list[object] = [
        transforms.Resize((224, 224), interpolation=transforms.InterpolationMode.BILINEAR),
    ]
    if train:
        ops.extend(
            [
                transforms.RandomHorizontalFlip(p=0.5),
                transforms.RandomRotation(degrees=15),
                transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.1),
            ]
        )
    ops.extend([transforms.ToTensor(), transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD)])
    return transforms.Compose(ops)


def build_backbone(arch: str, num_classes: int = 21) -> nn.Module:
    if arch == "mobilenet_v3_large":
        model = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.DEFAULT)
    else:
        model = mobilenet_v3_small(weights=MobileNet_V3_Small_Weights.DEFAULT)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    return model


def compute_classification_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    num_classes: int = 21,
) -> dict[str, object]:
    confusion = np.zeros((num_classes, num_classes), dtype=int)
    for t, p in zip(y_true, y_pred):
        confusion[int(t), int(p)] += 1

    per_class: dict[str, dict[str, float | int]] = {}
    f1s: list[float] = []
    for c in range(num_classes):
        tp = int(confusion[c, c])
        fp = int(confusion[:, c].sum() - tp)
        fn = int(confusion[c, :].sum() - tp)
        support = int(confusion[c, :].sum())
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        if support > 0:
            f1s.append(f1)
        per_class[str(c)] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": support,
        }

    accuracy = float((y_true == y_pred).mean()) if len(y_true) > 0 else 0.0
    macro_f1 = float(np.mean(f1s)) if f1s else 0.0
    return {
        "accuracy": round(accuracy, 4),
        "macro_f1": round(macro_f1, 4),
        "per_class": per_class,
        "confusion_matrix": confusion.tolist(),
    }


def fit_temperature(val_logits: torch.Tensor, val_labels: torch.Tensor) -> float:
    """Fits scalar temperature T > 0 on validation logits only."""
    temperature = nn.Parameter(torch.ones(1))
    optimizer = torch.optim.LBFGS([temperature], lr=0.05, max_iter=50)
    criterion = nn.CrossEntropyLoss()

    def _closure() -> torch.Tensor:
        optimizer.zero_grad()
        loss = criterion(val_logits / torch.clamp(temperature, min=0.05), val_labels)
        loss.backward()
        return loss

    optimizer.step(_closure)
    return float(torch.clamp(temperature.detach(), min=0.05).item())


def compute_ece(logits: np.ndarray, labels: np.ndarray, n_bins: int = 10) -> float:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    probs = np.exp(shifted) / np.sum(np.exp(shifted), axis=1, keepdims=True)
    confidences = np.max(probs, axis=1)
    predictions = np.argmax(probs, axis=1)
    accuracies = (predictions == labels).astype(float)

    ece = 0.0
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    for i in range(n_bins):
        mask = (confidences > bins[i]) & (confidences <= bins[i + 1])
        if np.any(mask):
            ece += (np.sum(mask) / len(labels)) * abs(
                float(np.mean(accuracies[mask])) - float(np.mean(confidences[mask]))
            )
    return round(float(ece), 4)


def collect_logits(
    model: nn.Module,
    loader: DataLoader,
    device: torch.device,
) -> tuple[torch.Tensor, torch.Tensor]:
    model.eval()
    all_logits, all_labels = [], []
    with torch.no_grad():
        for images, labels in loader:
            logits = model(images.to(device))
            all_logits.append(logits.cpu())
            all_labels.append(labels)
    return torch.cat(all_logits, dim=0), torch.cat(all_labels, dim=0)


def train_and_evaluate(
    data_dir: Path,
    classes_path: Path,
    output_dir: Path,
    arch: str = "mobilenet_v3_small",
    epochs: int = 15,
    batch_size: int = 32,
    lr: float = 3e-4,
    seed: int = 42,
    max_per_class: int = 0,
    freeze_backbone: bool = False,
) -> dict[str, object]:
    set_deterministic(seed)
    samples, dataset_stats = discover_and_deduplicate(data_dir, classes_path)
    num_classes = len(json.loads(classes_path.read_text(encoding="utf-8")))
    if max_per_class > 0:
        rng = random.Random(seed)
        by_cls: dict[int, list[SampleItem]] = {}
        for s in samples:
            by_cls.setdefault(s.label, []).append(s)
        capped: list[SampleItem] = []
        for _lbl, items in sorted(by_cls.items()):
            rng.shuffle(items)
            capped.extend(items[:max_per_class])
        samples = capped

    if len(samples) < 6:
        raise ValueError(f"Insufficient valid samples found in {data_dir}: {len(samples)}")

    train_s, val_s, test_s = split_by_group(samples, seed=seed)
    print(
        f"Dataset ready: {len(samples)} images (train={len(train_s)}, val={len(val_s)}, test={len(test_s)})",
        flush=True,
    )
    train_loader = DataLoader(LeafDataset(train_s, build_transforms(True)), batch_size=batch_size, shuffle=True)
    val_loader = DataLoader(LeafDataset(val_s, build_transforms(False)), batch_size=batch_size, shuffle=False)
    test_loader = DataLoader(LeafDataset(test_s, build_transforms(False)), batch_size=batch_size, shuffle=False)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = build_backbone(arch, num_classes=num_classes).to(device)

    counts = np.bincount([s.label for s in train_s], minlength=num_classes).astype(np.float32)
    weights = np.where(counts > 0, counts.sum() / (len(counts) * np.maximum(counts, 1.0)), 0.0)
    criterion = nn.CrossEntropyLoss(weight=torch.tensor(weights, device=device))
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, epochs))

    output_dir.mkdir(parents=True, exist_ok=True)
    best_ckpt = output_dir / f"{arch}_best.pt"
    best_val_f1 = -1.0

    if freeze_backbone:
        # Fast CPU transfer learning: extract backbone features once, then train classifier head.
        model.eval()
        def _extract_features(loader: DataLoader) -> tuple[torch.Tensor, torch.Tensor]:
            feats, lbls = [], []
            with torch.no_grad():
                for b_idx, (imgs, y) in enumerate(loader, start=1):
                    x = model.features(imgs.to(device))
                    x = model.avgpool(x)
                    x = torch.flatten(x, 1)
                    feats.append(x.cpu())
                    lbls.append(y)
                    if b_idx % 10 == 0 or b_idx == len(loader):
                        print(f"  Feature extraction batch {b_idx}/{len(loader)}", flush=True)
            return torch.cat(feats, dim=0), torch.cat(lbls, dim=0)

        print("Extracting train features...", flush=True)
        train_x, train_y = _extract_features(DataLoader(LeafDataset(train_s, build_transforms(False)), batch_size=batch_size, shuffle=False))
        print("Extracting val features...", flush=True)
        val_x, val_y = _extract_features(val_loader)
        print("Extracting test features...", flush=True)
        test_x, test_y = _extract_features(test_loader)

        head_optimizer = torch.optim.AdamW(model.classifier.parameters(), lr=max(lr, 1e-3), weight_decay=1e-4)
        head_scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(head_optimizer, T_max=max(1, epochs))
        for epoch in range(epochs):
            model.classifier.train()
            perm = torch.randperm(len(train_x))
            for i in range(0, len(train_x), batch_size):
                idx = perm[i : i + batch_size]
                head_optimizer.zero_grad()
                loss = criterion(model.classifier(train_x[idx].to(device)), train_y[idx].to(device))
                loss.backward()
                head_optimizer.step()
            head_scheduler.step()

            model.classifier.eval()
            with torch.no_grad():
                val_logits = model.classifier(val_x.to(device)).cpu()
            val_metrics = compute_classification_metrics(
                val_y.numpy(), val_logits.argmax(dim=1).numpy(), num_classes=num_classes
            )
            if (epoch + 1) % 5 == 0 or epoch == epochs - 1:
                print(
                    f"Head Epoch {epoch + 1}/{epochs} | val_acc={val_metrics['accuracy']:.4f} | val_macro_f1={val_metrics['macro_f1']:.4f}",
                    flush=True,
                )
            if float(val_metrics["macro_f1"]) > best_val_f1:
                best_val_f1 = float(val_metrics["macro_f1"])
                torch.save(model.state_dict(), best_ckpt)

        model.load_state_dict(torch.load(best_ckpt, map_location=device, weights_only=True))
        model.eval()
        with torch.no_grad():
            val_logits = model.classifier(val_x.to(device)).cpu()
            test_logits = model.classifier(test_x.to(device)).cpu()
        val_labels = val_y
        test_labels = test_y
    else:
        for epoch in range(epochs):
            model.train()
            for batch_idx, (images, labels) in enumerate(train_loader, start=1):
                optimizer.zero_grad()
                loss = criterion(model(images.to(device)), labels.to(device))
                loss.backward()
                optimizer.step()
                if batch_idx % 10 == 0 or batch_idx == len(train_loader):
                    print(
                        f"  Epoch {epoch + 1}/{epochs} batch {batch_idx}/{len(train_loader)} loss={loss.item():.4f}",
                        flush=True,
                    )
            scheduler.step()

            val_logits, val_labels = collect_logits(model, val_loader, device)
            val_preds = val_logits.argmax(dim=1).numpy()
            val_metrics = compute_classification_metrics(
            val_labels.numpy(), val_preds, num_classes=num_classes
        )
            print(
                f"Epoch {epoch + 1}/{epochs} | val_acc={val_metrics['accuracy']:.4f} | val_macro_f1={val_metrics['macro_f1']:.4f}",
                flush=True,
            )
            if float(val_metrics["macro_f1"]) > best_val_f1:
                best_val_f1 = float(val_metrics["macro_f1"])
                torch.save(model.state_dict(), best_ckpt)

        model.load_state_dict(torch.load(best_ckpt, map_location=device, weights_only=True))
        val_logits, val_labels = collect_logits(model, val_loader, device)
        test_logits, test_labels = collect_logits(model, test_loader, device)

    temperature = fit_temperature(val_logits, val_labels)
    test_np_logits = test_logits.numpy()
    test_np_labels = test_labels.numpy()
    test_metrics = compute_classification_metrics(
        test_np_labels, np.argmax(test_np_logits, axis=1), num_classes=num_classes
    )

    report = {
        "architecture": arch,
        "seed": seed,
        "dataset_stats": dataset_stats,
        "split_counts": {"train": len(train_s), "val": len(val_s), "test": len(test_s)},
        "best_val_macro_f1": best_val_f1,
        "temperature": round(temperature, 4),
        "test_ece_uncalibrated": compute_ece(test_np_logits, test_np_labels),
        "test_ece_calibrated": compute_ece(test_np_logits / temperature, test_np_labels),
        "test_metrics": test_metrics,
        "checkpoint": str(best_ckpt),
    }
    (output_dir / "eval_report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate CropGuard MobileNetV3.")
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--classes", type=Path, default=Path("ml/classes.json"))
    parser.add_argument("--output-dir", type=Path, default=Path("ml/artifacts"))
    parser.add_argument("--arch", choices=["mobilenet_v3_small", "mobilenet_v3_large"], default="mobilenet_v3_small")
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--max-per-class", type=int, default=0)
    parser.add_argument("--freeze-backbone", action="store_true")
    args = parser.parse_args()

    report = train_and_evaluate(
        data_dir=args.data_dir,
        classes_path=args.classes,
        output_dir=args.output_dir,
        arch=args.arch,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        seed=args.seed,
        max_per_class=args.max_per_class,
        freeze_backbone=args.freeze_backbone,
    )
    print(json.dumps({"best_val_macro_f1": report["best_val_macro_f1"], "test_macro_f1": report["test_metrics"]["macro_f1"]}, indent=2))


if __name__ == "__main__":
    main()
