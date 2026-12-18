from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_user_service, require_user
from app.api.schemas.user import CurrentUserResponse
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["users"])


@router.get("/me")
def get_current_user(
    user: Annotated[dict[str, object], Depends(require_user)],
    service: Annotated[UserService, Depends(get_user_service)],
) -> CurrentUserResponse:
    current_user = service.get_current_user(UUID(str(user["id"])))
    if current_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Current user was not found in the database",
        )
    return current_user
