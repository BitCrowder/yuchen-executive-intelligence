from pydantic import BaseModel


class SystemHealthCheck(BaseModel):
    status: str
    label: str
    detail: str


class SystemHealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    generated_at: str
    checks: dict[str, SystemHealthCheck]
