from datetime import UTC, datetime
from pathlib import Path
import tempfile

import pytest

from conftest import write_article
from server.article_queue import ArticleQueue
from web2kindle.content_store import QueuedArticle, ascii_safe_filename, resolve_publication_title
from web2kindle.epub_writer import EpubImage, write_epub
from server.queue_repository import ArticleDTO


def test_logs_write_summary(tmp_path: Path, monkeypatch) -> None:
    output_path = tmp_path / "article.epub"
    messages: list[str] = []
    monkeypatch.setattr(
        "web2kindle.epub_writer.logger.info",
        lambda message, *args: messages.append(message),
    )

    write_epub(
        output_path,
        html_document=(
            b"<html><head><title>Article</title></head>"
            b"<body><p>Text</p></body></html>"
        ),
        title="Article",
        language="en",
        identifier="urn:test:article",
        source_url="https://example.com/article",
        images=[],
    )

    assert output_path.is_file()
    assert any("Writing EPUB" in message for message in messages)
    assert any("Finished EPUB" in message for message in messages)


def test_rejects_a_missing_local_image_reference(
    tmp_path: Path,
    monkeypatch,
) -> None:
    output_path = tmp_path / "article.epub"
    messages: list[str] = []
    monkeypatch.setattr(
        "web2kindle.epub_writer.logger.error",
        lambda message, *args: messages.append(message % args),
    )

    with pytest.raises(
        ValueError,
        match="Article image is missing from the EPUB package",
    ):
        write_epub(
            output_path,
            html_document=(
                b"<html><head><title>Article</title></head>"
                b'<body><img src="images/missing.png"/></body></html>'
            ),
            title="Article",
            language="en",
            identifier="urn:test:article",
            source_url="https://example.com/article",
            images=[],
        )

    assert any("images/missing.png" in message for message in messages)
    assert not output_path.exists()


def test_rejects_unsafe_image_paths(tmp_path: Path) -> None:
    output_path = tmp_path / "article.epub"

    with pytest.raises(ValueError, match="Unsafe EPUB image path"):
        write_epub(
            output_path,
            html_document=(
                b"<html><head><title>Article</title></head>"
                b"<body><p>Text</p></body></html>"
            ),
            title="Article",
            language="en",
            identifier="urn:test:article",
            source_url="https://example.com/article",
            images=[
                EpubImage(
                    archive_path="../outside.png",
                    media_type="image/png",
                    content=b"not-an-image",
                )
            ],
        )

    assert not output_path.exists()


def _queued(identifier: str, title: str) -> QueuedArticle:
    from conftest import write_article

    root = Path(tempfile.mkdtemp()) / "queue"
    write_article(root / "pending" / identifier, identifier=identifier, title=title)
    return QueuedArticle(
        identifier=identifier,
        title=title,
        language="en",
        source_url=f"https://example.com/{identifier}",
        source_host="example.com",
        captured_at="2026-09-01T08:00:00Z",
        directory=root / "pending" / identifier,
    )


def test_resolve_publication_title_uses_article_title_for_single_article() -> None:
    article = _queued("a", "Solo read")
    assert resolve_publication_title([article]) == "Solo read"


def test_resolve_publication_title_prefers_custom_bundle_title() -> None:
    articles = [_queued("a", "First"), _queued("b", "Second")]
    assert resolve_publication_title(articles, bundle_title="My Trip") == "My Trip"


def test_resolve_publication_title_falls_back_to_timestamp_title() -> None:
    articles = [_queued("a", "First"), _queued("b", "Second")]
    moment = datetime(2026, 9, 1, 8, 30, tzinfo=UTC)
    assert resolve_publication_title(articles, bundle_title=None, created_at=moment) == (
        "web2kindle — 2026-09-01 08:30 UTC"
    )


def test_ascii_safe_filename_normalizes_accents_and_unsafe_characters() -> None:
    assert ascii_safe_filename("Zażółć gęślą jaźń!") == "Zazo_c_gesla_jazn"  # Polish ł has no NFKD decomposition
    assert ascii_safe_filename("a/b\\c:d*e?f") == "a_b_c_d_e_f"
    assert ascii_safe_filename("  --__--  ") == "web2kindle"
    assert ascii_safe_filename("café") == "cafe"


def test_ascii_safe_filename_limits_length_and_falls_back() -> None:
    long_title = "x" * 300
    assert len(ascii_safe_filename(long_title)) <= 120
    assert ascii_safe_filename("!!!") == "web2kindle"
    assert ascii_safe_filename("!!!", fallback="article") == "article"


def test_create_epub_stores_file_in_per_bundle_directory_with_slug_name(
    repository, queue_root: Path
) -> None:
    write_article(queue_root / "pending" / "a", identifier="a", title="Plain Title")
    repository.upsert_pending(
        ArticleDTO("a", "Plain Title", "en", "https://example.com/a", "example.com",
                   "2026-09-01T08:30:00Z")
    )
    queue = ArticleQueue(queue_root, repository=repository)
    epub_path, bundle_id = queue.create_epub(
        queue.pending(), title="Café Culture", bundle_id="bundle-1"
    )

    assert epub_path == queue.epub_directory / "bundle-1" / "w2k_Cafe_Culture.epub"
    assert epub_path.is_file()
    assert bundle_id == "bundle-1"


def test_create_epub_same_title_in_different_bundles_does_not_collide(
    repository, queue_root: Path
) -> None:
    write_article(queue_root / "pending" / "a", identifier="a", title="Same Title")
    repository.upsert_pending(
        ArticleDTO("a", "Same Title", "en", "https://example.com/a", "example.com",
                   "2026-09-01T08:30:00Z")
    )
    queue = ArticleQueue(queue_root, repository=repository)
    first = queue.create_epub(queue.pending(), title="Same Title", bundle_id="bundle-1")

    repository2_articles = [first]
    write_article(queue_root / "pending" / "b", identifier="b", title="Same Title")
    repository.upsert_pending(
        ArticleDTO("b", "Same Title", "en", "https://example.com/b", "example.com",
                   "2026-09-01T08:31:00Z")
    )
    second = queue.create_epub(queue.pending(), title="Same Title", bundle_id="bundle-2")

    assert first[0].parent == queue.epub_directory / "bundle-1"
    assert second[0].parent == queue.epub_directory / "bundle-2"
    assert first[0].name == second[0].name == "w2k_Same_Title.epub"
    assert first[0].is_file() and second[0].is_file()
    assert repository2_articles == [first]
