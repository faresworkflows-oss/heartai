from uuid import UUID

from app.api.schemas.user import CurrentUserResponse
from app.db.repositories.user_repository import UserRepository


class UserService:
    def __init__(self, repository: UserRepository) -> None:
        self.repository = repository

    def get_current_user(self, user_id: UUID) -> CurrentUserResponse | None:
        return self.repository.get(user_id)

