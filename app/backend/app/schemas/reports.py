from datetime import datetime
from enum import StrEnum
from pathlib import Path

from pydantic import BaseModel, Field


class ReportReadStatus(StrEnum):
    OK = "ok"
    PARSE_FAILED = "parse_failed"
    IGNORED = "ignored"


class EvidenceStatus(StrEnum):
    CONFIRMED = "confirmed"
    CANDIDATE = "candidate"
    MISSING = "missing"
    MANUAL_REVIEW_REQUIRED = "manual_review_required"


class SheetInfo(BaseModel):
    name: str
    rows: int
    cols: int
    role: str = Field(description="profit, balance_sheet, candidate, or ignored")
    role_status: EvidenceStatus
    evidence: list[str] = Field(default_factory=list)
    is_oversized: bool = False


class DataQualityIssue(BaseModel):
    code: str
    severity: str
    message: str
    next_action: str


class ReportFile(BaseModel):
    file_name: str
    relative_path: str
    absolute_path: Path
    suffix: str
    size_bytes: int
    modified_at: datetime
    sha256: str
    year: int | None
    month: int | None
    period_key: str | None
    period_status: EvidenceStatus
    read_status: ReportReadStatus
    status_label: str
    profit_sheet_status: EvidenceStatus
    balance_sheet_status: EvidenceStatus
    sheets: list[SheetInfo]
    quality_issues: list[DataQualityIssue]
    issue_count: int
    is_complete: bool
    error: str | None = None


class ReportScanSummary(BaseModel):
    reports_dir: Path
    data_source_status: str
    data_source_message: str
    discovered_files: int = 0
    ignored_files: int = 0
    ignored_by_reason: dict[str, int] = Field(default_factory=dict)
    total_files: int
    ok_files: int
    failed_files: int
    complete_files: int
    partial_files: int
    missing_period_files: int
    duplicate_periods: list[str]
    periods: list[str]
    first_period: str | None
    latest_period: str | None
    issue_counts: dict[str, int]
    scanned_at: datetime


class ReportScanResponse(BaseModel):
    summary: ReportScanSummary
    reports: list[ReportFile]


class ReportDataSourceDiagnostics(BaseModel):
    reports_dir: Path
    data_source_status: str
    data_source_message: str
    supported_suffixes: list[str]
    included_files: int
    ignored_files: int
    ignored_by_reason: dict[str, int]
    scan_rules: list[str]
    latest_period: str | None
    scanned_at: datetime
