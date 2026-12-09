from celery import Celery
from app.core.config import settings

celery_app = Celery(
    "docman_workers",
    broker=settings.REDIS_URL,
    backend=settings.REDIS_URL,
    include=["app.workers.tasks"]
)

# Configure Celery execution parameters
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_track_started=True,
    # Auto-retry configuration defaults can be specified here or on the task decorator
)
