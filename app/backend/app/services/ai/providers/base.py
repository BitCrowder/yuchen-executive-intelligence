from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Iterator

from app.services.ai.runtime_config import AiRuntimeConfig


class AiProviderError(RuntimeError):
    """Provider-side failure with a message that is safe to show to the user."""

    def __init__(self, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.retryable = retryable


class ChatProvider(ABC):
    """Adapter that turns a chat message list into model output."""

    def __init__(self, config: AiRuntimeConfig) -> None:
        self.config = config

    @abstractmethod
    def complete(self, messages: list[dict[str, str]]) -> str:
        """Return the full model answer."""

    @abstractmethod
    def stream(self, messages: list[dict[str, str]]) -> Iterator[str]:
        """Yield incremental text deltas."""
