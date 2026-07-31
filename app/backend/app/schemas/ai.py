from __future__ import annotations

from pydantic import BaseModel, Field

from app.services.ai.runtime_config import AiRuntimeConfig


class AiConversationMessage(BaseModel):
    role: str
    content: str


class AiDiagnosisRequest(BaseModel):
    question: str | None = None
    period_key: str | None = None
    messages: list[AiConversationMessage] = Field(default_factory=list)
    # Request-scoped BYOK credentials. Absent means "use local rules only".
    # The key is held in a SecretStr and is never persisted or logged.
    ai_config: AiRuntimeConfig | None = None


class AiProviderPreset(BaseModel):
    provider: str
    label: str
    base_url: str
    wire_api: str
    recommended_models: list[str] = Field(default_factory=list)
    api_key_hint: str
    docs_url: str | None = None


class AiConnectionTestRequest(BaseModel):
    ai_config: AiRuntimeConfig


class AiConnectionTestResponse(BaseModel):
    ok: bool
    message: str
    provider: str
    model: str
    latency_ms: int


class AiEvidenceItem(BaseModel):
    label: str
    value: str
    source: str


class AiDiagnosisResponse(BaseModel):
    mode: str
    provider: str
    model: str | None = None
    period_key: str | None = None
    confidence: float = 0
    conclusion: str
    evidence: list[AiEvidenceItem] = Field(default_factory=list)
    actions: list[str] = Field(default_factory=list)
    gaps: list[str] = Field(default_factory=list)
    raw_text: str | None = None


class AiRunAuditEntry(BaseModel):
    id: int
    user_id: str
    role: str
    period_key: str | None
    question: str
    mode: str
    model: str | None = None
    output_summary: str
    gap_summary: str
    created_at: str
