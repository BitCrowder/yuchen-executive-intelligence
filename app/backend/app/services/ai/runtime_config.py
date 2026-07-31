"""Request-scoped AI runtime configuration (BYOK).

The API key lives only inside a single request. It is never written to the
database, the audit log, the access log or any exception message. Everything in
this module either stores the key in a ``SecretStr`` or redacts it explicitly.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

from pydantic import BaseModel, Field, SecretStr, field_validator

AiProvider = Literal["openai", "volcengine_ark", "deepseek", "openai_compatible"]
WireApi = Literal["chat_completions", "responses"]

MIN_TIMEOUT_SECONDS = 5
MAX_TIMEOUT_SECONDS = 300
DEFAULT_TIMEOUT_SECONDS = 60


@dataclass(frozen=True)
class ProviderPreset:
    provider: AiProvider
    label: str
    base_url: str
    wire_api: WireApi
    recommended_models: tuple[str, ...]
    api_key_hint: str
    docs_url: str | None = None


PROVIDER_PRESETS: tuple[ProviderPreset, ...] = (
    ProviderPreset(
        provider="openai",
        label="OpenAI",
        base_url="https://api.openai.com/v1",
        wire_api="chat_completions",
        recommended_models=("gpt-4o-mini", "gpt-4o", "gpt-4.1-mini"),
        api_key_hint="以 sk- 开头的 OpenAI API Key",
        docs_url="https://platform.openai.com/api-keys",
    ),
    ProviderPreset(
        provider="volcengine_ark",
        label="火山方舟",
        base_url="https://ark.cn-beijing.volces.com/api/v3",
        wire_api="chat_completions",
        recommended_models=("doubao-pro-32k", "doubao-lite-32k"),
        api_key_hint="火山方舟控制台创建的 API Key",
        docs_url="https://www.volcengine.com/docs/82379",
    ),
    ProviderPreset(
        provider="deepseek",
        label="DeepSeek",
        base_url="https://api.deepseek.com/v1",
        wire_api="chat_completions",
        recommended_models=("deepseek-chat", "deepseek-reasoner"),
        api_key_hint="DeepSeek 开放平台 API Key",
        docs_url="https://platform.deepseek.com/api_keys",
    ),
    ProviderPreset(
        provider="openai_compatible",
        label="其他 OpenAI 兼容接口",
        base_url="",
        wire_api="chat_completions",
        recommended_models=(),
        api_key_hint="自建网关或第三方服务的 API Key",
        docs_url=None,
    ),
)

PRESETS_BY_PROVIDER: dict[str, ProviderPreset] = {preset.provider: preset for preset in PROVIDER_PRESETS}


class AiRuntimeConfig(BaseModel):
    """Temporary AI credentials supplied by the browser for a single request."""

    provider: AiProvider
    model: str
    api_key: SecretStr
    base_url: str | None = None
    wire_api: WireApi = "chat_completions"
    timeout_seconds: int = Field(default=DEFAULT_TIMEOUT_SECONDS, ge=MIN_TIMEOUT_SECONDS, le=MAX_TIMEOUT_SECONDS)

    @field_validator("model")
    @classmethod
    def _model_not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("模型名称不能为空")
        return cleaned

    @field_validator("api_key")
    @classmethod
    def _api_key_not_blank(cls, value: SecretStr) -> SecretStr:
        if not value.get_secret_value().strip():
            raise ValueError("API Key 不能为空")
        return value

    @field_validator("base_url")
    @classmethod
    def _base_url_shape(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().rstrip("/")
        if not cleaned:
            return None
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("API Base URL 必须以 http:// 或 https:// 开头")
        return cleaned

    def resolved_base_url(self) -> str:
        if self.base_url:
            return self.base_url
        preset = PRESETS_BY_PROVIDER.get(self.provider)
        if preset and preset.base_url:
            return preset.base_url
        raise ValueError("当前服务商没有默认 API Base URL，请在高级设置中填写。")

    def secret(self) -> str:
        return self.api_key.get_secret_value().strip()

    def redacted(self) -> dict[str, str | int]:
        """Log-safe representation. Never includes the API key."""
        return {
            "provider": self.provider,
            "model": self.model,
            "base_url": self.base_url or PRESETS_BY_PROVIDER.get(self.provider, PROVIDER_PRESETS[-1]).base_url,
            "wire_api": self.wire_api,
            "timeout_seconds": self.timeout_seconds,
        }

    def __repr__(self) -> str:  # pragma: no cover - defensive, mirrors __str__
        return f"AiRuntimeConfig({self.redacted()})"

    __str__ = __repr__


def redact_secrets(text: str, config: AiRuntimeConfig | None) -> str:
    """Strip an API key from provider error text before it reaches the user."""
    if not config:
        return text
    secret = config.secret()
    if not secret:
        return text
    cleaned = text.replace(secret, "***")
    if len(secret) > 8:
        cleaned = cleaned.replace(secret[:8], "***")
    return cleaned
