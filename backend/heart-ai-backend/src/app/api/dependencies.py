from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.connector import get_db
from app.db.repositories.user_repository import UserRepository
from app.db.repositories.video_repository import VideoRepository
from app.integrations.supabase.client import (
    SupabaseClient,
    get_supabase_client,
)
from app.services.user_service import UserService
from app.services.video_service import VideoService

security = HTTPBearer(auto_error=False)
settings_dependency = Depends(get_settings)
supabase_dependency = Depends(get_supabase_client)


def require_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(security),
    ] = None,
    settings: Settings = settings_dependency,
    supabase: SupabaseClient = supabase_dependency,
) -> dict[str, object]:
    if not settings.auth_enabled:
        return {"id": "development-user"}

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A bearer token is required",
        )

    token = credentials.credentials.strip()
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="A bearer token is required",
        )

    try:
        response = supabase.get_user(token)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
        ) from exc

    if response.user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
        )
    return {"id": response.user.id}


def get_video_service(
    db: Annotated[Session, Depends(get_db)],
) -> VideoService:
    repository = VideoRepository(db)
    return VideoService(repository)


def get_user_service(
    db: Annotated[Session, Depends(get_db)],
) -> UserService:
    repository = UserRepository(db)
    return UserService(repository)

