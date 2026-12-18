#!/usr/bin/env python3
"""
Download PlantVillage and lay it out as one folder per class.

Usage (from the repo root):

    python ml/get_plantvillage.py
    python ml/get_plantvillage.py --crops tomato potato grape corn
    python ml/get_plantvillage.py --all
    python ml/get_plantvillage.py --limit 200 --out ml/data_small

Output:

    data/<Class_Name>/<image>.JPG
"""

import argparse
import os
import re
import shutil
import sys
import urllib.request
import zipfile

URL = "https://huggingface.co/datasets/mohanty/PlantVillage/resolve/main/data.zip"
ZIP_NAME = "plantvillage_data.zip"

CROP_PREFIXES = {
    "tomato": ["Tomato___"],
    "potato": ["Potato___"],
    "grape": ["Grape___"],
    "corn": ["Corn_(maize)___", "Corn___"],
    "apple": ["Apple___"],
    "cherry": ["Cherry_(including_sour)___"],
    "peach": ["Peach___"],
    "pepper": ["Pepper,_bell___"],
    "strawberry": ["Strawberry___"],
    "blueberry": ["Blueberry___"],
    "raspberry": ["Raspberry___"],
    "soybean": ["Soybean___"],
    "squash": ["Squash___"],
    "orange": ["Orange___"],
}


def safe(name):
    """Turn 'Corn_(maize)___Common_rust_' into 'Corn_maize_Common_rust'."""
    name = name.rstrip("/")
    name = name.replace("___", "_")
    name = re.sub(r"[^A-Za-z0-9_]+", "_", name)
    name = re.sub(r"_+", "_", name).strip("_")
    return name


def download(path):
    if os.path.exists(path) and os.path.getsize(path) > 1_000_000_000:
        print(f"Using existing {path} ({os.path.getsize(path)/1e9:.2f} GB)")
        return
    print(f"Downloading {URL}")

    def hook(blocks, block_size, total):
        if total <= 0:
            return
        done = blocks * block_size
        pct = min(100.0, done * 100.0 / total)
        mb = done / 1e6
        sys.stdout.write(f"\r  {pct:5.1f}%  {mb:8.0f} MB")
        sys.stdout.flush()

    urllib.request.urlretrieve(URL, path, reporthook=hook)
    print()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="ml/data", help="output folder (default: ml/data)")
    ap.add_argument("--crops", nargs="*", default=["tomato", "potato", "grape", "corn"],
                    help="crops to keep (default: tomato potato grape corn)")
    ap.add_argument("--all", action="store_true", help="keep every crop in the dataset")
    ap.add_argument("--limit", type=int, default=0,
                    help="max images per class, for a quick smoke test (0 = all)")
    ap.add_argument("--zip", default=ZIP_NAME, help="where to keep the downloaded zip")
    args = ap.parse_args()

    if args.all:
        prefixes = None
    else:
        prefixes = []
        for c in args.crops:
            key = c.lower().strip()
            if key not in CROP_PREFIXES:
                sys.exit(f"Unknown crop '{c}'. Choose from: {', '.join(sorted(CROP_PREFIXES))}")
            prefixes.extend(CROP_PREFIXES[key])

    download(args.zip)

    out = args.out
    os.makedirs(out, exist_ok=True)

    print(f"Extracting into {out}/ ...")
    counts = {}
    skipped = 0
    with zipfile.ZipFile(args.zip) as z:
        members = [m for m in z.namelist() if m.startswith("raw/color/") and m.lower().endswith((".jpg", ".jpeg", ".png"))]
        print(f"  {len(members)} colour images in the archive")

        for m in members:
            parts = m.split("/")
            if len(parts) < 4:
                continue
            cls = parts[2]
            if prefixes is not None and not any(cls.startswith(p) for p in prefixes):
                skipped += 1
                continue
            if args.limit and counts.get(cls, 0) >= args.limit:
                continue
            target_dir = os.path.join(out, safe(cls))
            os.makedirs(target_dir, exist_ok=True)
            with z.open(m) as src, open(os.path.join(target_dir, os.path.basename(m)), "wb") as dst:
                shutil.copyfileobj(src, dst)
            counts[cls] = counts.get(cls, 0) + 1

    total = sum(counts.values())
    print()
    print(f"Done. {total} images in {len(counts)} classes, {skipped} skipped as other crops.")
    for cls in sorted(counts):
        print(f"  {safe(cls):<48} {counts[cls]:>6}")
    print(f"Now train:  python ml/train_mobilenetv3.py --data-dir {out}")


if __name__ == "__main__":
    main()
