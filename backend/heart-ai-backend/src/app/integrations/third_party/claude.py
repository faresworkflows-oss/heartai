import json
from functools import lru_cache
from typing import Any

from anthropic import Anthropic

from app.core.config import Settings, get_settings


class ClaudeClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client: Anthropic | None = None

    def connect(self) -> Anthropic:
        if self._client is None:
            if not self.settings.anthropic_api_key:
                raise RuntimeError("ANTHROPIC_API_KEY must be configured")
            self._client = Anthropic(api_key=self.settings.anthropic_api_key)
        return self._client

    def generate_text(
        self,
        prompt: str,
        *,
        system: str | None = None,
        max_tokens: int = 1024,
    ) -> str:
        response = self.connect().messages.create(
            model=self.settings.claude_model,
            max_tokens=max_tokens,
            system=system or "",
            messages=[{"role": "user", "content": prompt}],
        )
        text_blocks = [
            block.text
            for block in response.content
            if block.type == "text"
        ]
        if not text_blocks:
            raise RuntimeError("Claude returned no text content")
        return "\n".join(text_blocks)

    def generate_json(
        self,
        prompt: str,
        *,
        system: str | None = None,
        max_tokens: int = 1024,
    ) -> Any:
        text = self.generate_text(
            prompt,
            system=system,
            max_tokens=max_tokens,
        )
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise RuntimeError("Claude returned invalid JSON") from exc


@lru_cache
def get_claude_client() -> ClaudeClient:
    return ClaudeClient(get_settings())

