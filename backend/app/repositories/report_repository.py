from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Protocol

from pydantic import ValidationError

from app.core.logging import get_logger
from app.schemas.report import SyncedReportRecord

logger = get_logger("cropguard.report_repository")


class ReportRepository(Protocol):
    def get_by_idempotency_key(self, idempotency_key: str) -> SyncedReportRecord | None: ...

    def save(self, record: SyncedReportRecord) -> SyncedReportRecord: ...

    def list_all(self, farmer_id: str | None = None) -> list[SyncedReportRecord]: ...


class LocalJsonReportRepository:
    """Thread-safe JSON file repository for offline/dev operation without MongoDB Atlas."""

    def __init__(self, reports_file: Path) -> None:
        self.reports_file = reports_file
        self._lock = threading.Lock()

    def _read_all(self) -> list[dict]:
        if not self.reports_file.exists():
            return []
        raw = self.reports_file.read_text(encoding="utf-8")
        if not raw.strip():
            return []
        data = json.loads(raw)
        return data if isinstance(data, list) else []

    def _write_all(self, items: list[dict]) -> None:
        self.reports_file.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.reports_file.with_suffix(".tmp")
        tmp_path.write_text(json.dumps(items, indent=2), encoding="utf-8")
        tmp_path.replace(self.reports_file)

    def get_by_idempotency_key(self, idempotency_key: str) -> SyncedReportRecord | None:
        with self._lock:
            for item in self._read_all():
                if item.get("idempotency_key") == idempotency_key:
                    return SyncedReportRecord.model_validate(item)
        return None

    def save(self, record: SyncedReportRecord) -> SyncedReportRecord:
        with self._lock:
            items = self._read_all()
            for item in items:
                if item.get("idempotency_key") == record.idempotency_key:
                    return SyncedReportRecord.model_validate(item)
            items.insert(0, record.model_dump(mode="json"))
            self._write_all(items)
            return record

    def list_all(self, farmer_id: str | None = None) -> list[SyncedReportRecord]:
        with self._lock:
            records: list[SyncedReportRecord] = []
            for item in self._read_all():
                try:
                    records.append(SyncedReportRecord.model_validate(item))
                except ValidationError as exc:
                    logger.warning(
                        "Skipping legacy or invalid report record '%s': %s",
                        item.get("server_report_id", "unknown"),
                        exc.errors()[0].get("msg") if exc.errors() else exc,
                    )
        if farmer_id is not None:
            return [rec for rec in records if rec.farmer_id == farmer_id]
        return records
