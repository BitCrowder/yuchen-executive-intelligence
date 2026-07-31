from pydantic import BaseModel


class LoginRequest(BaseModel):
    username: str
    password: str


class SessionUser(BaseModel):
    id: str
    name: str
    role: str
    role_label: str


class LoginResponse(BaseModel):
    token: str
    user: SessionUser


class PermissionSummary(BaseModel):
    role: str
    can_manage_settings: bool
    can_rescan_reports: bool
    can_export_reports: bool
    can_use_ai: bool
    data_scope: str
