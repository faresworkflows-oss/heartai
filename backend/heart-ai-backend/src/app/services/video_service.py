from uuid import UUID

from app.api.schemas.video import CreateVideoRequest, VideoJobResponse
from app.db.repositories.video_repository import VideoRepository


class VideoService:
    def __init__(self, repository: VideoRepository) -> None:
        self.repository = repository

    def create_job(self, request: CreateVideoRequest) -> VideoJobResponse:
        return self.repository.create(request)

    def get_job(self, job_id: UUID) -> VideoJobResponse | None:
        return self.repository.get(job_id)

