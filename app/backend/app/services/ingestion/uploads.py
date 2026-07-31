from __future__ import annotations

import shutil
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
import re

from app.schemas.auth import SessionUser
from app.schemas.ingestion import ReportUploadRecord
from app.services.reports.scanner import ReportScanner


class ReportUploadStore:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path.expanduser().resolve()
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.uploads_dir = self.db_path.parent / "report_uploads"
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        self._init_db()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path)
        connection.row_factory = sqlite3.Row
        return connection

    def _init_db(self) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                create table if not exists report_uploads (
                    id integer primary key autoincrement,
                    period_key text,
                    file_name text not null,
                    stored_path text not null,
                    sha256 text not null,
                    review_status text not null,
                    read_status text not null,
                    is_complete integer not null,
                    issue_count integer not null,
                    uploaded_by text not null,
                    uploaded_at text not null,
                    reviewed_by text,
                    reviewed_at text
                )
                """
            )
            columns = {row["name"] for row in connection.execute("pragma table_info(report_uploads)").fetchall()}
            if "original_file_name" not in columns:
                connection.execute("alter table report_uploads add column original_file_name text")

    def register(self, source_path: Path, user: SessionUser) -> ReportUploadRecord:
        source = source_path.expanduser().resolve()
        if not source.exists() or not source.is_file():
            raise ValueError("source_not_found")
        if source.suffix.lower() not in {".xlsx", ".xlsm"}:
            raise ValueError("unsupported_report_type")

        uploaded_at = _now()
        target_name = self._target_name(uploaded_at, source.name)
        target = self.uploads_dir / target_name
        shutil.copy2(source, target)
        return self._register_stored_file(target, user, uploaded_at, source.name)

    def register_bytes(self, file_name: str, content: bytes, user: SessionUser) -> ReportUploadRecord:
        source_name = Path(file_name).name
        if Path(source_name).suffix.lower() not in {".xlsx", ".xlsm"}:
            raise ValueError("unsupported_report_type")
        if not content:
            raise ValueError("empty_file")
        uploaded_at = _now()
        target = self.uploads_dir / self._target_name(uploaded_at, source_name)
        target.write_bytes(content)
        return self._register_stored_file(target, user, uploaded_at, source_name)

    def materialize_effective_report(self, upload_id: int, reports_dir: Path) -> Path:
        record = self.get_upload(upload_id)
        if record is None:
            raise ValueError("upload_not_found")
        if record.review_status != "effective":
            raise ValueError("upload_not_effective")
        source = Path(record.stored_path)
        if not source.exists():
            raise ValueError("stored_file_missing")
        reports_dir = reports_dir.expanduser().resolve()
        reports_dir.mkdir(parents=True, exist_ok=True)
        if record.period_key:
            self._archive_existing_period_reports(record.period_key, reports_dir)
        target = reports_dir / self._safe_materialized_name(record.file_name)
        shutil.copy2(source, target)
        return target

    def _register_stored_file(self, target: Path, user: SessionUser, uploaded_at: str, original_file_name: str) -> ReportUploadRecord:
        scanned = ReportScanner(self.uploads_dir).scan()
        report = next((item for item in scanned.reports if Path(item.absolute_path) == target), None)
        if report is None:
            raise ValueError("scan_failed")

        with self._connect() as connection:
            cursor = connection.execute(
                """
                insert into report_uploads(
                    period_key,
                    file_name,
                    stored_path,
                    original_file_name,
                    sha256,
                    review_status,
                    read_status,
                    is_complete,
                    issue_count,
                    uploaded_by,
                    uploaded_at
                )
                values (?, ?, ?, ?, ?, 'pending_review', ?, ?, ?, ?, ?)
                """,
                (
                    report.period_key,
                    report.file_name,
                    str(target),
                    original_file_name,
                    report.sha256,
                    report.read_status,
                    1 if report.is_complete else 0,
                    report.issue_count,
                    user.name,
                    uploaded_at,
                ),
            )
            upload_id = int(cursor.lastrowid)
        record = self.get_upload(upload_id)
        if record is None:
            raise ValueError("upload_record_missing")
        return record

    @staticmethod
    def _target_name(uploaded_at: str, file_name: str) -> str:
        safe_name = re.sub(r"[^\w\u4e00-\u9fff.\-()（）]+", "_", Path(file_name).name)
        return f"{uploaded_at.replace(':', '').replace('+', '_')}-{safe_name}"

    @staticmethod
    def _safe_materialized_name(file_name: str) -> str:
        return re.sub(r"[^\w\u4e00-\u9fff.\-()（）]+", "_", Path(file_name).name)

    @staticmethod
    def _archive_existing_period_reports(period_key: str, reports_dir: Path) -> None:
        archive_dir = reports_dir / "已被上传版本替换"
        for report in ReportScanner(reports_dir).scan().reports:
            if report.period_key != period_key:
                continue
            source = Path(report.absolute_path)
            if archive_dir in source.parents:
                continue
            archive_dir.mkdir(parents=True, exist_ok=True)
            target = archive_dir / f"{_now().replace(':', '').replace('+', '_')}-{source.name}"
            shutil.move(str(source), target)

    def list_uploads(self) -> list[ReportUploadRecord]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                select *
                from report_uploads
                order by id desc
                """
            ).fetchall()
        return [self._record(row) for row in rows]

    def get_upload(self, upload_id: int) -> ReportUploadRecord | None:
        with self._connect() as connection:
            row = connection.execute("select * from report_uploads where id = ?", (upload_id,)).fetchone()
        return self._record(row) if row else None

    def activate(self, upload_id: int, user: SessionUser) -> ReportUploadRecord:
        record = self.get_upload(upload_id)
        if record is None:
            raise ValueError("upload_not_found")
        reviewed_at = _now()
        with self._connect() as connection:
            if record.period_key:
                connection.execute(
                    """
                    update report_uploads
                    set review_status = 'superseded',
                        reviewed_by = ?,
                        reviewed_at = ?
                    where period_key = ?
                      and review_status = 'effective'
                    """,
                    (user.name, reviewed_at, record.period_key),
                )
            connection.execute(
                """
                update report_uploads
                set review_status = 'effective',
                    reviewed_by = ?,
                    reviewed_at = ?
                where id = ?
                """,
                (user.name, reviewed_at, upload_id),
            )
        activated = self.get_upload(upload_id)
        if activated is None:
            raise ValueError("upload_record_missing")
        return activated

    @staticmethod
    def _record(row: sqlite3.Row) -> ReportUploadRecord:
        file_name = row["original_file_name"] if "original_file_name" in row.keys() and row["original_file_name"] else row["file_name"]
        return ReportUploadRecord(
            id=row["id"],
            period_key=row["period_key"],
            file_name=file_name,
            stored_path=Path(row["stored_path"]),
            sha256=row["sha256"],
            review_status=row["review_status"],
            read_status=row["read_status"],
            is_complete=bool(row["is_complete"]),
            issue_count=row["issue_count"],
            uploaded_by=row["uploaded_by"],
            uploaded_at=row["uploaded_at"],
            reviewed_by=row["reviewed_by"],
            reviewed_at=row["reviewed_at"],
        )


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()
