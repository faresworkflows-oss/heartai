from datetime import datetime
from uuid import UUID

from pydantic import BaseModel


class CurrentUserResponse(BaseModel):
    id: UUID
    email: str | None = None
    created_at: datetime
    user_metadata: dict[str, object] | None = None

