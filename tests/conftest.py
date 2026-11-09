from __future__ import annotations

import json
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import Engine
from sqlalchemy.orm import Session, sessionmaker

from web2kindle.database import create_queue_engine, create_session_factory, initialize_database
from web2kindle.queue_repository import QueueRepository


@pytest.fixture
def queue_root(tmp_path: Path) -> Path:
    return tmp_path / "queue"


@pytest.fixture
def engine(queue_root: Path) -> Iterator[Engine]:
    engine = create_queue_engine(queue_root)
    initialize_database(engine)
    try:
        yield engine
    finally:
        engine.dispose()


@pytest.fixture
def session_factory(engine: Engine) -> sessionmaker[Session]:
    return create_session_factory(engine)


@pytest.fixture
def repository(session_factory: sessionmaker[Session], queue_root: Path) -> QueueRepository:
    return QueueRepository(session_factory, queue_root)


def write_article(
    directory: Path,
    *,
    identifier: str,
    title: str = "Article",
    language: str = "en",
    source_url: str = "https://example.com/read",
    captured_at: str = "2026-09-01T08:30:00+00:00",
) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    (directory / "article.html").write_text(
        (
            f"<html lang='{language}'><head><title>{title}</title></head>"
            "<body><p>Text</p></body></html>"
        ),
        encoding="utf-8",
    )
    (directory / "metadata.json").write_text(
        json.dumps(
            {
                "identifier": identifier,
                "title": title,
                "language": language,
                "source_url": source_url,
                "captured_at": captured_at,
            }
        ),
        encoding="utf-8",
    )
