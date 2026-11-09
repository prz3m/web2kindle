from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from server.api import create_app
from web2kindle.database import (
    create_queue_engine,
    create_session_factory,
    initialize_database,
)
from web2kindle.queue_repository import QueueRepository
from web2kindle.seed_database import generate_seed_database


def read_seed(database_file: Path, content_root: Path):
    engine = create_queue_engine(database_file=database_file)
    initialize_database(engine)
    repository = QueueRepository(create_session_factory(engine), content_root)
    return engine, repository


def test_generate_seed_database_contains_varied_database_only_data(
    tmp_path: Path,
) -> None:
    database_file = tmp_path / "nested" / "seed.sqlite3"

    generated = generate_seed_database(database_file)

    assert generated == database_file
    assert list(database_file.parent.iterdir()) == [database_file]
    content_root = tmp_path / "content"
    engine, repository = read_seed(database_file, content_root)
    try:
        pending = repository.pending_articles()
        history = repository.history()
        assert pending.article_count == 20
        assert len(pending.ungrouped_articles) == 8
        assert len(pending.to_send_articles) == 2
        assert len(pending.delivery_articles) == 1
        assert pending.delivery_articles[0].send_error
        assert len(pending.draft_bundles) == 5
        assert sorted(bundle.article_count for bundle in pending.draft_bundles) == [
            0, 0, 1, 3, 5,
        ]
        pending_articles = pending.ungrouped_articles + pending.to_send_articles + pending.delivery_articles + [
            article for bundle in pending.draft_bundles for article in bundle.articles
        ]
        assert len({article.identifier for article in pending_articles}) == 20
        assert len({article.source_host for article in pending_articles}) >= 8
        assert {article.language for article in pending_articles} >= {"en", "es", "pl", "fr"}
        assert any("Zażółć" in article.title for article in pending_articles)
        assert any(len(article.title) > 140 for article in pending_articles)
        assert any(article.source_host is None for article in pending_articles)
        assert any(bundle.title is None for bundle in pending.draft_bundles)
        assert len(history) == 20
        assert max(bundle.article_count for bundle in history) == 24
        assert sum(bundle.article_count for bundle in history) == 186
        assert [bundle.sent_at for bundle in history] == sorted(
            (bundle.sent_at for bundle in history), reverse=True
        )
        assert any(bundle.title is None for bundle in history)
        assert any(bundle.title for bundle in history)
        assert len({
            article.identifier for bundle in history for article in bundle.articles
        }) == 186
        assert not content_root.exists()
    finally:
        engine.dispose()

    app = create_app(
        documents_dir=content_root,
        database_file=database_file,
        mount_static=False,
        simulate_send=True,
        start_sender=False,
    )
    with TestClient(app) as client:
        queue = client.get("/api/queue").json()
        assert queue["article_count"] == 20
        assert len(client.get("/api/history").json()["bundles"]) == 20
        largest = max(queue["draft_bundles"], key=lambda bundle: bundle["article_count"])
        response = client.post("/api/send", json={"draft_bundle_id": largest["bundle_id"]})
        assert response.status_code == 200
        assert response.json()["article_count"] == 5
        assert client.get("/api/queue").json()["article_count"] == 15
        sent = client.get("/api/history").json()["bundles"][0]
        assert sent["articles"] == largest["articles"]
        assert sent["title"] == largest["title"]
    assert not content_root.exists()


def test_generate_seed_database_refuses_existing_target(tmp_path: Path) -> None:
    database_file = tmp_path / "existing.sqlite3"
    database_file.write_bytes(b"valuable")

    with pytest.raises(FileExistsError, match="Database already exists"):
        generate_seed_database(database_file)

    assert database_file.read_bytes() == b"valuable"


def test_force_replaces_only_selected_database(tmp_path: Path) -> None:
    database_file = tmp_path / "existing.sqlite3"
    sibling = tmp_path / "keep.txt"
    database_file.write_bytes(b"old")
    sibling.write_bytes(b"keep")

    generate_seed_database(database_file, force=True)

    assert database_file.read_bytes() != b"old"
    assert sibling.read_bytes() == b"keep"


def test_failed_force_generation_preserves_target_and_siblings(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    database_file = tmp_path / "existing.sqlite3"
    sibling = tmp_path / "keep.txt"
    database_file.write_bytes(b"old")
    sibling.write_bytes(b"keep")

    def fail(_repository: QueueRepository) -> None:
        raise RuntimeError("seed failed")

    monkeypatch.setattr("web2kindle.seed_database.populate_seed_data", fail)

    with pytest.raises(RuntimeError, match="seed failed"):
        generate_seed_database(database_file, force=True)

    assert database_file.read_bytes() == b"old"
    assert sibling.read_bytes() == b"keep"
    assert sorted(path.name for path in tmp_path.iterdir()) == [
        "existing.sqlite3",
        "keep.txt",
    ]


def test_seed_queue_and_history_are_repeatable(tmp_path: Path) -> None:
    snapshots = []
    for name in ("first", "second"):
        database_file = generate_seed_database(tmp_path / f"{name}.sqlite3")
        app = create_app(
            documents_dir=tmp_path / "content",
            database_file=database_file,
            mount_static=False,
        )
        with TestClient(app) as client:
            snapshots.append((client.get("/api/queue").json(), client.get("/api/history").json()))
    assert snapshots[0] == snapshots[1]
