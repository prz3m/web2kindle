"""FastAPI dependency providers for application-facing modules."""

from __future__ import annotations

from typing import Annotated

from fastapi import Depends, Request

from .queue_repository import QueueRepository
from .service.queue import QueueService


def get_queue_repository(request: Request) -> QueueRepository:
    return request.app.state.repository


def get_queue_service(
    repository: Annotated[QueueRepository, Depends(get_queue_repository)],
    request: Request,
) -> QueueService:
    return QueueService(
        repository=repository,
        article_queue=request.app.state.article_queue,
        sender=request.app.state.sender,
        queue_lock=request.app.state.queue_lock,
        send_lock=request.app.state.send_lock,
    )
