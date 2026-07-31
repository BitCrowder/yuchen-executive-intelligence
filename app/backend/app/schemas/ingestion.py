from pathlib import Path

from pydantic import BaseModel


class RegisterReportUploadRequest(BaseModel):
    source_path: Path


class ReportUploadRecord(BaseModel):
    id: int
    period_key: str | None
    file_name: str
    stored_path: Path
    sha256: str
    review_status: str
    read_status: str
    is_complete: bool
    issue_count: int
    uploaded_by: str
    uploaded_at: str
    reviewed_by: str | None = None
    reviewed_at: str | None = None
