from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPO_ROOT = BACKEND_ROOT.parent


@dataclass(frozen=True)
class Settings:
    env: str
    jwt_secret: str
    jwt_algorithm: str
    jwt_expire_minutes: int
    storage_dir: Path
    reports_file: Path
    field_cases_file: Path
    onnx_model_path: Path
    classes_path: Path
    cors_origins: tuple[str, ...]
    mongodb_uri: str | None
    mongodb_db_name: str
    users_file: Path
    max_upload_bytes: int = 15 * 1024 * 1024


def load_settings() -> Settings:
    env = os.getenv("CROPGUARD_ENV", "development")
    jwt_secret = os.getenv("CROPGUARD_JWT_SECRET", "")
    if not jwt_secret:
        if env == "production":
            raise RuntimeError("CROPGUARD_JWT_SECRET must be set in production.")
        jwt_secret = "cropguard-local-dev-secret-do-not-use-in-prod"

    cors_raw = os.getenv(
        "CROPGUARD_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
    )
    cors_origins = tuple(origin.strip() for origin in cors_raw.split(",") if origin.strip())

    return Settings(
        env=env,
        jwt_secret=jwt_secret,
        jwt_algorithm=os.getenv("CROPGUARD_JWT_ALGORITHM", "HS256"),
        jwt_expire_minutes=int(os.getenv("CROPGUARD_JWT_EXPIRE_MINUTES", "1440")),
        storage_dir=Path(os.getenv("CROPGUARD_STORAGE_DIR", str(BACKEND_ROOT / "data" / "storage"))),
        reports_file=Path(os.getenv("CROPGUARD_REPORTS_FILE", str(BACKEND_ROOT / "data" / "reports.json"))),
        field_cases_file=Path(
            os.getenv("CROPGUARD_FIELD_CASES_FILE", str(BACKEND_ROOT / "data" / "field_cases.json"))
        ),
        onnx_model_path=Path(
            os.getenv(
                "CROPGUARD_ONNX_MODEL_PATH",
                str(BACKEND_ROOT / "models" / "mobilenetv3_large_cloud.onnx"),
            )
        ),
        classes_path=Path(os.getenv("CROPGUARD_CLASSES_PATH", str(REPO_ROOT / "ml" / "classes.json"))),
        cors_origins=cors_origins,
        mongodb_uri=os.getenv("MONGODB_URI") or None,
        mongodb_db_name=os.getenv("MONGODB_DB_NAME", "cropguard"),
        users_file=Path(os.getenv("CROPGUARD_USERS_FILE", str(BACKEND_ROOT / "data" / "users.json"))),
    )
