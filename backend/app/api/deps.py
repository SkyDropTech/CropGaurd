from __future__ import annotations

from functools import lru_cache

from app.core.config import Settings, load_settings
from app.repositories.image_storage import LocalObjectImageStorage
from app.repositories.field_case_repository import LocalJsonFieldCaseRepository
from app.repositories.mongo_repository import MongoFieldCaseRepository, MongoReportRepository
from app.repositories.report_repository import LocalJsonReportRepository
from app.repositories.user_repository import LocalJsonUserRepository
from app.services.assistant_service import CropGuardAssistantService
from app.services.cloud_inference import CloudInferenceService
from app.services.sync_service import SyncService


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings()


@lru_cache(maxsize=1)
def get_report_repository() -> LocalJsonReportRepository | MongoReportRepository:
    settings = get_settings()
    if settings.mongodb_uri:
        return MongoReportRepository(settings.mongodb_uri, settings.mongodb_db_name)
    return LocalJsonReportRepository(settings.reports_file)


@lru_cache(maxsize=1)
def get_field_case_repository() -> LocalJsonFieldCaseRepository | MongoFieldCaseRepository:
    settings = get_settings()
    if settings.mongodb_uri:
        return MongoFieldCaseRepository(settings.mongodb_uri, settings.mongodb_db_name)
    return LocalJsonFieldCaseRepository(settings.field_cases_file)


@lru_cache(maxsize=1)
def get_user_repository() -> LocalJsonUserRepository:
    settings = get_settings()
    return LocalJsonUserRepository(settings.users_file)


@lru_cache(maxsize=1)
def get_image_storage() -> LocalObjectImageStorage:
    settings = get_settings()
    return LocalObjectImageStorage(
        root_dir=settings.storage_dir,
        max_bytes=settings.max_upload_bytes,
    )


@lru_cache(maxsize=1)
def get_cloud_inference() -> CloudInferenceService:
    settings = get_settings()
    return CloudInferenceService(
        model_path=settings.onnx_model_path,
        classes_path=settings.classes_path,
    )


def get_sync_service() -> SyncService:
    return SyncService(
        repository=get_report_repository(),
        image_storage=get_image_storage(),
        cloud_inference=get_cloud_inference(),
    )


def get_assistant_service() -> CropGuardAssistantService:
    return CropGuardAssistantService(field_cases=get_field_case_repository())
