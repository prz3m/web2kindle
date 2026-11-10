from __future__ import annotations

from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path
from sqlite3 import Connection as SQLiteConnection

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from .models import Base


def sqlite_path(queue_root: str | Path) -> Path:
    return Path(queue_root).expanduser().resolve() / "web2kindle.sqlite3"


def sqlite_url(database_file: str | Path) -> str:
    path = Path(database_file).expanduser().resolve()
    return f"sqlite+pysqlite:///{path.as_posix()}"


def create_queue_engine(
    queue_root: str | Path | None = None,
    *,
    database_file: str | Path | None = None,
) -> Engine:
    if database_file is None:
        if queue_root is None:
            raise ValueError("queue_root or database_file is required")
        database_path = sqlite_path(queue_root)
    else:
        database_path = Path(database_file).expanduser().resolve()
    database_path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        sqlite_url(database_path),
        connect_args={
            "autocommit": False,
            "timeout": 5,
            "check_same_thread": False,
        },
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
        if isinstance(dbapi_connection, SQLiteConnection):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, expire_on_commit=False)


def initialize_database(engine: Engine) -> None:
    """Create the current schema on a fresh database; no upgrade migrations."""
    Base.metadata.create_all(engine)


@contextmanager
def session_scope(factory: sessionmaker[Session]) -> Generator[Session]:
    with factory() as session:
        with session.begin():
            yield session
