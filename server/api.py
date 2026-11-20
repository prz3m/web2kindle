from __future__ import annotations

import logging
from collections.abc import AsyncGenerator, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from web2kindle.capture import DOCUMENTS_DIR
from web2kindle.gmail import send_to_kindle

from .article_queue import ArticleQueue
from .database import create_queue_engine, create_session_factory, initialize_database
from .queue_repository import QueueRepository
from .workflow_errors import WorkflowError
from .service.queue import QueueWorkflow
from .frontend import mount_frontend
from .errors import workflow_error_response
from .routes import router
from .settings import ServerSettings
from .worker import DeliveryWorker
from .service.delivery import QueueSender

logger = logging.getLogger("web2kindle.server.api")


@dataclass(frozen=True, slots=True)
class _AppConfig:
    queue_root: Path
    database_file: str | Path | None
    simulate_send: bool
    kindle_sender: Callable[[str], str]
    send_interval_seconds: float
    start_sender: bool


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncGenerator[None]:
    config: _AppConfig = app.state.config
    engine = create_queue_engine(config.queue_root, database_file=config.database_file)
    initialize_database(engine)
    session_factory = create_session_factory(engine)
    repository = QueueRepository(session_factory, config.queue_root)

    app.state.engine = engine
    app.state.repository = repository
    app.state.article_queue = ArticleQueue(config.queue_root, repository=repository)
    app.state.simulated_send_log = Path(engine.url.database).with_suffix(".simulated-sends.log")

    app.state.article_queue.recover_deletions()
    repository.recover_interrupted_sends()
    app.state.sender = QueueSender(
        repository=repository,
        article_queue=app.state.article_queue,
        kindle_sender=config.kindle_sender,
        simulate_send=config.simulate_send,
        simulated_send_log=app.state.simulated_send_log,
        send_lock=app.state.send_lock,
        queue_lock=app.state.queue_lock,
        send_interval_seconds=config.send_interval_seconds,
    )
    app.state.workflow = QueueWorkflow(
        repository=repository,
        article_queue=app.state.article_queue,
        sender=app.state.sender,
        queue_lock=app.state.queue_lock,
        send_lock=app.state.send_lock,
    )
    worker = DeliveryWorker(app.state.workflow.send_next)
    if config.start_sender:
        worker.start()

    if config.simulate_send:
        logger.warning(
            "Send simulation is enabled; sends will update SQLite "
            "without content or delivery work; debug log: %s",
            app.state.simulated_send_log,
        )
    try:
        yield
    finally:
        worker.stop()
        engine.dispose()


def create_app(
    *,
    settings: ServerSettings | None = None,
    documents_dir: str | Path | None = None,
    database_file: str | Path | None = None,
    simulate_send: bool = False,
    kindle_sender: Callable[[str], str] = send_to_kindle,
    mount_static: bool = True,
    frontend_dist_dir: str | Path | None = None,
    send_interval_seconds: float = 60,
    start_sender: bool = True,
) -> FastAPI:
    if settings is not None:
        documents_dir = settings.documents_dir
        database_file = settings.database_file
        simulate_send = settings.simulate_send
        send_interval_seconds = settings.send_interval_seconds
        start_sender = settings.start_sender
        mount_static = settings.mount_static
        frontend_dist_dir = settings.frontend_dist_dir
    if send_interval_seconds < 0:
        raise ValueError("send_interval_seconds must be nonnegative")
    config = _AppConfig(
        queue_root=Path(documents_dir or DOCUMENTS_DIR).expanduser() / "queue",
        database_file=database_file,
        simulate_send=simulate_send,
        kindle_sender=kindle_sender,
        send_interval_seconds=send_interval_seconds,
        start_sender=start_sender,
    )
    app = FastAPI(lifespan=_lifespan)

    @app.exception_handler(WorkflowError)
    def workflow_error_handler(_request: Request, error: WorkflowError) -> JSONResponse:
        return workflow_error_response(error)

    app.state.config = config
    app.state.send_lock = Lock()
    app.state.queue_lock = Lock()
    app.include_router(router)

    if mount_static:
        mount_frontend(app, frontend_dist_dir)
    return app


app = create_app()
