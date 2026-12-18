from datetime import UTC, datetime
from unittest.mock import Mock
from uuid import UUID

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.api.dependencies import (
    get_user_service,
    get_video_service,
    require_user,
)
from app.api.schemas.user import CurrentUserResponse
from app.api.schemas.video import VideoJobResponse
from app.db.models.video_job import VideoJob
from app.db.repositories.video_repository import VideoRepository
from app.main import app
from app.services.user_service import UserService
from app.services.video_service import VideoService


def test_create_video() -> None:
    now = datetime.now(UTC)
    service = Mock(spec=VideoService)
    service.create_job.return_value = VideoJobResponse(
        job_id="d9edb8a5-6dda-4e3a-a706-a69bfec92104",
        status="queued",
        created_at=now,
        updated_at=now,
    )
    app.dependency_overrides[get_video_service] = lambda: service
    app.dependency_overrides[require_user] = lambda: {"id": "test-user"}

    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/videos",
                json={
                    "child_name": "Alex",
                    "behaviour": "good",
                    "script": "Keep being kind!",
                },
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 202
    assert response.json()["status"] == "queued"


def test_get_current_user() -> None:
    now = datetime.now(UTC)
    service = Mock(spec=UserService)
    service.get_current_user.return_value = CurrentUserResponse(
        id=UUID("d9edb8a5-6dda-4e3a-a706-a69bfec92104"),
        email="alex@example.com",
        created_at=now,
        user_metadata={"name": "Alex"},
    )
    app.dependency_overrides[get_user_service] = lambda: service
    app.dependency_overrides[require_user] = lambda: {
        "id": "d9edb8a5-6dda-4e3a-a706-a69bfec92104"
    }

    try:
        with TestClient(app) as client:
            response = client.get("/api/users/me")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    assert response.json()["email"] == "alex@example.com"
    assert response.json()["user_metadata"] == {"name": "Alex"}


def test_video_repository_persists_and_reads_job() -> None:
    engine = create_engine("sqlite+pysqlite:///:memory:")
    VideoJob.__table__.create(engine)

    with Session(engine) as session:
        repository = VideoRepository(session)
        request = Mock(
            child_name="Alex",
            behaviour="good",
            script="Keep being kind!",
        )

        created = repository.create(request)
        loaded = repository.get(UUID(created.job_id))

    assert loaded is not None
    assert loaded.job_id == created.job_id
    assert loaded.status == "queued"
    assert loaded.created_at == created.created_at

    engine.dispose()
