from functools import lru_cache
from typing import Any

from supabase import Client, create_client

from app.core.config import Settings, get_settings


class SupabaseClient:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client: Client | None = None

    def connect(self) -> Client:
        if self._client is None:
            if (
                not self.settings.supabase_url
                or not self.settings.supabase_service_role_key
            ):
                raise RuntimeError(
                    "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured"
                )
            self._client = create_client(
                self.settings.supabase_url,
                self.settings.supabase_service_role_key,
            )
        return self._client

    def upload_file(
        self,
        path: str,
        file: bytes,
        *,
        content_type: str,
        upsert: bool = False,
    ) -> dict[str, Any]:
        response = (
            self.connect()
            .storage.from_(self.settings.supabase_video_bucket)
            .upload(
                path,
                file,
                file_options={
                    "content-type": content_type,
                    "upsert": str(upsert).lower(),
                },
            )
        )
        return response

    def download_file(self, path: str) -> bytes:
        return (
            self.connect()
            .storage.from_(self.settings.supabase_video_bucket)
            .download(path)
        )

    def get_public_url(self, path: str) -> str:
        response = (
            self.connect()
            .storage.from_(self.settings.supabase_video_bucket)
            .get_public_url(path)
        )
        return response

    def create_signed_url(self, path: str, expires_in: int) -> str:
        response = (
            self.connect()
            .storage.from_(self.settings.supabase_video_bucket)
            .create_signed_url(path, expires_in)
        )
        return response["signedURL"]

    def get_user(self, access_token: str) -> Any:
        return self.connect().auth.get_user(access_token)


@lru_cache
def get_supabase_client() -> SupabaseClient:
    return SupabaseClient(get_settings())

