from pydantic import BaseModel


class ManagementReportExportRequest(BaseModel):
    period_key: str | None = None
    format: str = "markdown"


class ManagementReportExportResponse(BaseModel):
    audit_id: int
    file_name: str
    content_type: str
    content: str
    generated_at: str


class ExportAuditEntry(BaseModel):
    id: int
    user_id: str
    role: str
    export_type: str
    period_key: str | None
    file_name: str
    created_at: str


class AuditEvent(BaseModel):
    event_type: str
    actor: str
    role: str
    target: str
    period_key: str | None = None
    status: str
    created_at: str
