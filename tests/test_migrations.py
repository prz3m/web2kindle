from __future__ import annotations

from pathlib import Path

from sqlalchemy import inspect

from server.database import create_queue_engine, sqlite_path, initialize_database
from server.models import Base


def test_schema_initialization_is_repeatable(tmp_path: Path) -> None:
    engine = create_queue_engine(tmp_path / "queue")
    try:
        initialize_database(engine)
        initialize_database(engine)
        assert set(Base.metadata.tables) == set(inspect(engine).get_table_names())
    finally:
        engine.dispose()


def test_schema_matches_orm_tables(engine: object) -> None:
    inspector = inspect(engine)
    assert set(Base.metadata.tables) <= set(inspector.get_table_names())
    article_columns = {column["name"] for column in inspector.get_columns("articles")}
    assert article_columns == {
        "id",
        "title",
        "language",
        "source_url",
        "source_host",
        "captured_at",
        "sent_bundle_id",
        "draft_bundle_id",
        "reading_position",
    }
    article_foreign_keys = {
        (fk["constrained_columns"][0], fk["referred_table"], fk["name"])
        for fk in inspector.get_foreign_keys("articles")
    }
    assert ("sent_bundle_id", "sent_bundles", "fk_articles_sent_bundle_id") in article_foreign_keys
    assert (
        "draft_bundle_id",
        "draft_bundles",
        "fk_articles_draft_bundle_id",
    ) in article_foreign_keys
    assert inspector.get_foreign_keys("articles")
    article_index_names = {
        index["name"] for index in inspector.get_indexes("articles")
    }
    assert {
        "articles_ungrouped_order",
        "articles_draft_bundle_order",
        "articles_by_bundle",
    } <= article_index_names
    delivery_columns = {column["name"] for column in inspector.get_columns("delivery_jobs")}
    assert delivery_columns == {"article_id", "requested_at", "status", "error"}


def test_draft_bundles_table_schema(engine: object) -> None:
    inspector = inspect(engine)
    assert "draft_bundles" in set(inspector.get_table_names())
    columns = {column["name"]: column for column in inspector.get_columns("draft_bundles")}
    assert set(columns) == {"id", "title", "created_at"}
    assert columns["id"]["primary_key"] == 1  # SQLAlchemy returns 1 for primary key, not True
    assert columns["title"]["nullable"] is True
    assert columns["created_at"]["nullable"] is False
    assert inspector.get_pk_constraint("draft_bundles")["constrained_columns"] == ["id"]


def test_draft_bundle_foreign_key_restricts_deletion(engine: object) -> None:
    from sqlalchemy import text
    from server.database import initialize_database

    # Initialize the current schema
    initialize_database(engine)
    
    inspector = inspect(engine)
    draft_bundle_fks = {
        fk["constrained_columns"][0]: fk["referred_table"]
        for fk in inspector.get_foreign_keys("articles")
        if fk["referred_table"] == "draft_bundles"
    }
    assert "draft_bundle_id" in draft_bundle_fks
    
    # Check that the foreign key constraint is defined correctly
    fk_constraint = None
    for fk in inspector.get_foreign_keys("articles"):
        if fk["referred_table"] == "draft_bundles":
            fk_constraint = fk
            break
    
    assert fk_constraint is not None, "Foreign key constraint to draft_bundles should exist"
    assert fk_constraint["options"].get("ondelete") == "RESTRICT", "Foreign key should have RESTRICT delete rule"
    assert fk_constraint["name"] == "fk_articles_draft_bundle_id", "Foreign key should have correct name"


def test_explicit_database_file_is_independent_of_queue_root(tmp_path: Path) -> None:
    queue_root = tmp_path / "content" / "queue"
    database_file = tmp_path / "databases" / "selected.sqlite3"
    engine = create_queue_engine(queue_root, database_file=database_file)
    try:
        initialize_database(engine)
        assert database_file.is_file()
        assert not sqlite_path(queue_root).exists()
        assert not queue_root.exists()
    finally:
        engine.dispose()
