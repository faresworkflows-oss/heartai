from uuid import UUID

from sqlalchemy.orm import Session

from app.api.schemas.video import CreateVideoRequest, VideoJobResponse
from app.db.models.video_job import VideoJob


class VideoRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create(self, request: CreateVideoRequest) -> VideoJobResponse:
        job = VideoJob(
            status="queued",
            child_name=request.child_name,
            behaviour=request.behaviour,
            script=request.script,
        )
        self.db.add(job)
        self.db.commit()
        self.db.refresh(job)
        return self._to_response(job)

    def get(self, job_id: UUID) -> VideoJobResponse | None:
        job = self.db.get(VideoJob, job_id)
        if job is None:
            return None
        return self._to_response(job)

    @staticmethod
    def _to_response(job: VideoJob) -> VideoJobResponse:
        return VideoJobResponse(
            job_id=str(job.id),
            status=job.status,
            video_url=job.video_url,
            error_message=job.error_message,
            created_at=job.created_at,
            updated_at=job.updated_at,
        )

