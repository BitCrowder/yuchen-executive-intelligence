from __future__ import annotations

import json
import socket
import urllib.error
import urllib.request
from collections.abc import Iterator

from app.services.ai.providers.base import AiProviderError, ChatProvider
from app.services.ai.runtime_config import AiRuntimeConfig, redact_secrets

TEMPERATURE = 0.2
MAX_ERROR_DETAIL_CHARS = 300


class OpenAiCompatibleProvider(ChatProvider):
    """Talks to any endpoint that speaks the OpenAI chat or responses wire format.

    Covers OpenAI, 火山方舟, DeepSeek and self-hosted gateways.
    """

    def __init__(self, config: AiRuntimeConfig) -> None:
        super().__init__(config)
        self.base_url = config.resolved_base_url()

    def complete(self, messages: list[dict[str, str]]) -> str:
        if self.config.wire_api == "responses":
            return self._complete_responses(messages)
        return self._complete_chat_completions(messages)

    def stream(self, messages: list[dict[str, str]]) -> Iterator[str]:
        if self.config.wire_api == "responses":
            yield from self._stream_endpoint("/responses", self._responses_payload(messages, stream=True))
            return
        yield from self._stream_endpoint("/chat/completions", self._chat_payload(messages, stream=True))

    def _chat_payload(self, messages: list[dict[str, str]], stream: bool) -> dict:
        return {
            "model": self.config.model,
            "messages": messages,
            "temperature": TEMPERATURE,
            "stream": stream,
        }

    def _responses_payload(self, messages: list[dict[str, str]], stream: bool) -> dict:
        return {
            "model": self.config.model,
            "input": messages,
            "temperature": TEMPERATURE,
            "stream": stream,
        }

    def _complete_chat_completions(self, messages: list[dict[str, str]]) -> str:
        body = self._post_json("/chat/completions", self._chat_payload(messages, stream=False))
        choices = body.get("choices") or []
        if not choices:
            raise AiProviderError("模型返回为空，请确认模型名称是否正确。")
        message = choices[0].get("message") or {}
        content = message.get("content")
        if not isinstance(content, str) or not content.strip():
            raise AiProviderError("模型未返回有效文本。")
        return content.strip()

    def _complete_responses(self, messages: list[dict[str, str]]) -> str:
        body = self._post_json("/responses", self._responses_payload(messages, stream=False))
        content = body.get("output_text")
        if isinstance(content, str) and content.strip():
            return content.strip()

        text_parts: list[str] = []
        for item in body.get("output") or []:
            if not isinstance(item, dict):
                continue
            for content_item in item.get("content", []):
                text = content_item.get("text") if isinstance(content_item, dict) else None
                if isinstance(text, str) and text.strip():
                    text_parts.append(text.strip())
        if text_parts:
            return "\n".join(text_parts)
        raise AiProviderError("模型未返回有效文本。")

    def _build_request(self, path: str, payload: dict, *, stream: bool) -> urllib.request.Request:
        headers = {
            "Authorization": f"Bearer {self.config.secret()}",
            "Content-Type": "application/json",
        }
        if stream:
            headers["Accept"] = "text/event-stream"
        return urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            method="POST",
            headers=headers,
        )

    def _post_json(self, path: str, payload: dict) -> dict:
        request = self._build_request(path, payload, stream=False)
        try:
            with urllib.request.urlopen(request, timeout=self.config.timeout_seconds) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise self._http_error(exc) from None
        except (urllib.error.URLError, socket.timeout, TimeoutError) as exc:
            raise self._network_error(exc) from None

    def _stream_endpoint(self, path: str, payload: dict) -> Iterator[str]:
        request = self._build_request(path, payload, stream=True)
        try:
            with urllib.request.urlopen(request, timeout=self.config.timeout_seconds) as response:
                yield from self._read_sse(response)
        except urllib.error.HTTPError as exc:
            raise self._http_error(exc) from None
        except (urllib.error.URLError, socket.timeout, TimeoutError) as exc:
            raise self._network_error(exc) from None

    def _read_sse(self, response) -> Iterator[str]:
        event_name = ""
        data_lines: list[str] = []
        for raw_line in response:
            line = raw_line.decode("utf-8", errors="replace").strip()
            if not line:
                if data_lines:
                    data = "\n".join(data_lines)
                    if data.strip() == "[DONE]":
                        return
                    chunk = self._extract_stream_delta(data, event_name)
                    if chunk:
                        yield chunk
                    data_lines = []
                    event_name = ""
                continue
            if line.startswith("event:"):
                event_name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data_lines.append(line.split(":", 1)[1].strip())

    @staticmethod
    def _extract_stream_delta(data: str, event_name: str = "") -> str:
        try:
            payload = json.loads(data)
        except json.JSONDecodeError:
            return ""

        payload_type = payload.get("type") or event_name
        if payload_type in {"response.output_text.delta", "output_text.delta"}:
            delta = payload.get("delta")
            return delta if isinstance(delta, str) else ""

        if isinstance(payload.get("delta"), str):
            return payload["delta"]

        choices = payload.get("choices") or []
        if choices and isinstance(choices[0], dict):
            delta = choices[0].get("delta") or {}
            content = delta.get("content") if isinstance(delta, dict) else None
            if isinstance(content, str):
                return content

        output_text = payload.get("output_text")
        if payload_type in {"response.output_text.done", "output_text.done"} and isinstance(output_text, str):
            return output_text
        return ""

    def _http_error(self, exc: urllib.error.HTTPError) -> AiProviderError:
        try:
            detail = exc.read().decode("utf-8", errors="replace")[:MAX_ERROR_DETAIL_CHARS]
        except Exception:  # pragma: no cover - body already consumed
            detail = ""
        detail = redact_secrets(detail, self.config)
        guidance = {
            401: "API Key 无效或已过期，请重新填写。",
            403: "API Key 没有访问该模型的权限，请确认账号开通情况。",
            404: f"接口地址或模型不存在，请检查 Base URL（{self.base_url}）和模型名称（{self.config.model}）。",
            429: "请求过于频繁或额度不足，请稍后重试。",
        }.get(exc.code)
        if guidance is None:
            guidance = "模型服务返回错误，请检查服务商状态后重试。" if exc.code >= 500 else "请求被模型服务拒绝，请检查配置。"
        message = f"{guidance}（HTTP {exc.code}）"
        if detail:
            message = f"{message} 服务商返回：{detail}"
        return AiProviderError(message, retryable=exc.code in {429, 500, 502, 503, 504})

    def _network_error(self, exc: Exception) -> AiProviderError:
        reason = redact_secrets(str(exc), self.config)[:MAX_ERROR_DETAIL_CHARS]
        return AiProviderError(
            f"无法连接模型服务，请检查网络、Base URL（{self.base_url}）或调大超时时间。原因：{reason}",
            retryable=True,
        )


def build_provider(config: AiRuntimeConfig) -> ChatProvider:
    """All four presets speak the OpenAI wire format today."""
    return OpenAiCompatibleProvider(config)
