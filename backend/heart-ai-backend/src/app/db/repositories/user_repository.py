from uuid import UUID

from sqlalchemy.orm import Session

from app.api.schemas.user import CurrentUserResponse
from app.db.models.auth_user import AuthUser


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, user_id: UUID) -> CurrentUserResponse | None:
        user = self.db.get(AuthUser, user_id)
        if user is None:
            return None
        return CurrentUserResponse(
            id=user.id,
            email=user.email,
            created_at=user.created_at,
            user_metadata=user.raw_user_meta_data,
        )

