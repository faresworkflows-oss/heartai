from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CreateVideoRequest(BaseModel):
    child_name: str = Field(min_length=1, max_length=100)
    behaviour: Literal["good", "naughty"]
    script: str = Field(min_length=1, max_length=4000)


class VideoJobResponse(BaseModel):
    job_id: str
    status: Literal["queued", "processing", "completed", "failed"]
    video_url: str | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime

