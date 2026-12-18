from fastapi import APIRouter

from app.api.routes import health, users, videos

router = APIRouter()
router.include_router(health.router)
router.include_router(users.router)
router.include_router(videos.router)

