from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.dependencies import get_video_service, require_user
from app.api.schemas.video import CreateVideoRequest, VideoJobResponse
from app.services.video_service import VideoService

router = APIRouter(prefix="/videos", tags=["videos"])


@router.post("", status_code=status.HTTP_202_ACCEPTED)
def create_video(
    request: CreateVideoRequest,
    service: Annotated[VideoService, Depends(get_video_service)],
    _: Annotated[dict[str, object], Depends(require_user)],
) -> VideoJobResponse:
    return service.create_job(request)


@router.get("/{job_id}")
def get_video(
    job_id: UUID,
    service: Annotated[VideoService, Depends(get_video_service)],
    _: Annotated[dict[str, object], Depends(require_user)],
) -> VideoJobResponse:
    job = service.get_job(job_id)
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Video job not found",
        )
    return job

