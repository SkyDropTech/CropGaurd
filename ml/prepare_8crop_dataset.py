"""Prepare and clean the 8-crop CropGuard dataset in ml/data_8crops/."""

from __future__ import annotations

import hashlib
import io
import json
import re
import shutil
from pathlib import Path

from PIL import Image

HF_CROPS: dict[str, str] = {
    "Banana": "Project-AgML/banana_leaf_disease_classification",
    "Cotton": "Project-AgML/cotton_leaf_disease_classification",
    "Sugarcane": "Project-AgML/sugarcane_leaf_disease_classification",
    "Onion": "Project-AgML/COLD_onion_leaf_disease_classification",
    "Pomegranate": "Project-AgML/pomegranate_disease_classification",
    "Soybean": "Project-AgML/soybean_leaf_disease_classification",
}

LOCAL_PLANTVILLAGE_PREFIXES = ("Tomato_", "Potato_")


def safe_label(crop: str, raw_label: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", raw_label).strip("_")
    if cleaned.lower().startswith(crop.lower() + "_"):
        return f"{crop}_{cleaned[len(crop) + 1 :]}"
    if cleaned.lower() == crop.lower():
        return f"{crop}_sample"
    return f"{crop}_{cleaned}"


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def prepare_dataset(
    plantvillage_dir: Path = Path("ml/data"),
    out_dir: Path = Path("ml/data_8crops"),
) -> dict[str, object]:
    from datasets import load_dataset

    out_dir.mkdir(parents=True, exist_ok=True)
    seen_hashes: set[str] = set()
    class_counts: dict[str, int] = {}
    stats = {"duplicates_skipped": 0, "unreadable_skipped": 0, "sources": {}}

    # 1. Copy Tomato and Potato from existing PlantVillage ml/data/
    if plantvillage_dir.exists():
        pv_count = 0
        for cls_dir in sorted(plantvillage_dir.iterdir()):
            if not cls_dir.is_dir() or not cls_dir.name.startswith(LOCAL_PLANTVILLAGE_PREFIXES):
                continue
            target_dir = out_dir / cls_dir.name
            target_dir.mkdir(parents=True, exist_ok=True)
            for img_path in sorted(cls_dir.iterdir()):
                if not img_path.is_file():
                    continue
                raw = img_path.read_bytes()
                try:
                    with Image.open(io.BytesIO(raw)) as im:
                        im.verify()
                except Exception:
                    stats["unreadable_skipped"] += 1
                    continue
                h = sha256_bytes(raw)
                if h in seen_hashes:
                    stats["duplicates_skipped"] += 1
                    continue
                seen_hashes.add(h)
                dst = target_dir / img_path.name
                if not dst.exists():
                    shutil.copy2(img_path, dst)
                class_counts[cls_dir.name] = class_counts.get(cls_dir.name, 0) + 1
                pv_count += 1
        stats["sources"]["PlantVillage (Tomato+Potato)"] = pv_count
        print(f"Copied Tomato+Potato from {plantvillage_dir}: {pv_count} images", flush=True)

    # 2. Download 6 Project-AgML datasets from HuggingFace
    for crop, repo_id in HF_CROPS.items():
        print(f"Downloading {crop} from {repo_id}...", flush=True)
        ds_dict = load_dataset(repo_id)
        crop_saved = 0
        for split_name, ds in ds_dict.items():
            # Identify image and label columns
            img_col = "image" if "image" in ds.column_names else ds.column_names[0]
            lbl_col = "label" if "label" in ds.column_names else ds.column_names[1]
            lbl_feature = ds.features.get(lbl_col)
            names = getattr(lbl_feature, "names", None)

            for idx, row in enumerate(ds):
                raw_lbl = row[lbl_col]
                if names is not None and isinstance(raw_lbl, int):
                    lbl_str = str(names[raw_lbl])
                else:
                    lbl_str = str(raw_lbl)
                folder_name = safe_label(crop, lbl_str)
                target_dir = out_dir / folder_name
                target_dir.mkdir(parents=True, exist_ok=True)

                pil_img = row[img_col]
                if not isinstance(pil_img, Image.Image):
                    stats["unreadable_skipped"] += 1
                    continue
                buf = io.BytesIO()
                try:
                    pil_img.convert("RGB").save(buf, format="JPEG", quality=92)
                except Exception:
                    stats["unreadable_skipped"] += 1
                    continue
                raw_bytes = buf.getvalue()
                h = sha256_bytes(raw_bytes)
                if h in seen_hashes:
                    stats["duplicates_skipped"] += 1
                    continue
                seen_hashes.add(h)

                out_file = target_dir / f"{split_name}_{idx:05d}.jpg"
                out_file.write_bytes(raw_bytes)
                class_counts[folder_name] = class_counts.get(folder_name, 0) + 1
                crop_saved += 1

        stats["sources"][f"{crop} ({repo_id})"] = crop_saved
        print(f"  Saved {crop_saved} unique images for {crop}", flush=True)

    audit = {
        "total_images": sum(class_counts.values()),
        "total_classes": len(class_counts),
        "class_counts": dict(sorted(class_counts.items())),
        **stats,
    }
    (out_dir / "dataset_audit.json").write_text(json.dumps(audit, indent=2), encoding="utf-8")
    print(f"Done! Total: {audit['total_images']} images across {audit['total_classes']} classes.", flush=True)
    return audit


if __name__ == "__main__":
    prepare_dataset()
