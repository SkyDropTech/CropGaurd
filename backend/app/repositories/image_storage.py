from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


class LocalObjectImageStorage:
    """Stores validated leaf images under deterministic object keys."""

    def __init__(self, root_dir: Path, max_bytes: int = 15 * 1024 * 1024) -> None:
        self.root_dir = root_dir
        self.max_bytes = max_bytes

    async def save_upload(self, upload: UploadFile, farmer_id: str) -> tuple[str, bytes]:
        content_type = (upload.content_type or "").lower()
        if content_type not in ALLOWED_IMAGE_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image format. Allowed: JPEG, PNG, WebP.",
            )

        data = await upload.read()
        if len(data) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded image is empty.",
            )
        if len(data) > self.max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail="Uploaded image exceeds 15 MB limit.",
            )

        ext = ALLOWED_IMAGE_TYPES[content_type]
        safe_farmer = "".join(ch for ch in farmer_id if ch.isalnum() or ch in {"-", "_"}) or "farmer"
        object_key = f"leaf-images/{safe_farmer}/{uuid4().hex}{ext}"
        target_path = self.root_dir / object_key
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(data)
        return object_key, data
