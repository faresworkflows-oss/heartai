from functools import lru_cache
from typing import Any

import httpx

from app.core.config import Settings, get_settings


class HeyGenClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client: httpx.Client | None = None

    def connect(self) -> httpx.Client:
        if self._client is None:
            if not self.settings.heygen_api_key:
                raise RuntimeError("HEYGEN_API_KEY must be configured")
            self._client = httpx.Client(
                base_url=self.settings.heygen_base_url,
                headers={"X-Api-Key": self.settings.heygen_api_key},
                timeout=self.settings.heygen_timeout_seconds,
            )
        return self._client

    def create_video(self, payload: dict[str, Any]) -> dict[str, Any]:
        response = self.connect().post("/v2/video/generate", json=payload)
        response.raise_for_status()
        return response.json()

    def get_video_status(self, video_id: str) -> dict[str, Any]:
        response = self.connect().get(
            "/v1/video_status.get",
            params={"video_id": video_id},
        )
        response.raise_for_status()
        return response.json()

    def list_avatars(self) -> dict[str, Any]:
        response = self.connect().get("/v2/avatars")
        response.raise_for_status()
        return response.json()

    def list_voices(self) -> dict[str, Any]:
        response = self.connect().get("/v2/voices")
        response.raise_for_status()
        return response.json()

    def close(self) -> None:
        if self._client is not None:
            self._client.close()
            self._client = None


@lru_cache
def get_heygen_client() -> HeyGenClient:
    return HeyGenClient(get_settings())
