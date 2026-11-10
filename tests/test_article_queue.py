from __future__ import annotations

from pathlib import Path

import pytest

from server.article_queue import ArticleQueue
from web2kindle.content_store import ArticleContentMissingError
from web2kindle.capture import PreparedArticle
from server.queue_repository import ArticleDTO


def add_pending_record(repository, identifier: str) -> None:
    repository.upsert_pending(
        ArticleDTO(
            identifier,
            f"Article {identifier}",
            "en",
            f"https://example.com/{identifier}",
            "example.com",
            "2026-09-01T08:30:00Z",
        )
    )


def test_add_publishes_manifest_and_repository_row(
    monkeypatch: pytest.MonkeyPatch,
    repository,
    queue_root: Path,
) -> None:
    def prepare(self):
        self.html_path.parent.mkdir(parents=True, exist_ok=True)
        self.html_path.write_bytes(
            b"<html><head><title>Example</title></head><body><p>Text</p></body></html>"
        )
        return PreparedArticle(
            title="Example",
            language="en",
            source_url="https://example.com/article",
            html_path=self.html_path,
        )

    monkeypatch.setattr("web2kindle.content_store.Converter.prepare", prepare)
    queue = ArticleQueue(queue_root, repository=repository)

    article = queue.add("<html></html>", "https://example.com/article?x=1")

    assert (queue_root / "pending" / article.identifier / "article.html").is_file()
    assert repository.pending_articles().ungrouped_articles[0].identifier == article.identifier


def test_database_write_failure_preserves_published_pending_directory(
    monkeypatch: pytest.MonkeyPatch,
    repository,
    queue_root: Path,
) -> None:
    def prepare(self):
        self.html_path.parent.mkdir(parents=True, exist_ok=True)
        self.html_path.write_bytes(
            b"<html><head><title>Example</title></head><body><p>Text</p></body></html>"
        )
        return PreparedArticle("Example", "en", "https://example.com/article", self.html_path)

    class FailingRepository:
        def upsert_pending(self, _article):
            raise RuntimeError("database down")

    failing_repository = FailingRepository()
    monkeypatch.setattr("web2kindle.content_store.Converter.prepare", prepare)
    queue = ArticleQueue(queue_root, repository=failing_repository)

    with pytest.raises(RuntimeError, match="database down"):
        queue.add("<html></html>", "https://example.com/article")

    assert len(list((queue_root / "pending").iterdir())) == 1
    response = repository.pending_articles()
    assert response.ungrouped_articles == [] and response.draft_bundles == []


def test_send_finalization_moves_exact_snapshot_after_sender_acceptance(
    repository,
    queue_root: Path,
) -> None:
    from conftest import write_article

    write_article(queue_root / "pending" / "a", identifier="a", title="A")
    write_article(queue_root / "pending" / "b", identifier="b", title="B")
    repository.upsert_pending(
        ArticleDTO(
            "a",
            "A",
            "en",
            "https://example.com/read",
            "example.com",
            "2026-09-01T08:30:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            "b",
            "B",
            "en",
            "https://example.com/read",
            "example.com",
            "2026-09-01T08:31:00Z",
        )
    )
    queue = ArticleQueue(queue_root, repository=repository)
    snapshot = queue.pending()
    epub_path, bundle_id = queue.create_epub(snapshot)

    assert epub_path.is_file()
    queue.mark_sent(snapshot, bundle_id, sent_at="2026-09-01T09:00:00Z")

    assert not (queue_root / "pending" / "a").exists()
    assert (queue_root / "sent" / bundle_id / "a").is_dir()
    response = repository.pending_articles()
    assert response.ungrouped_articles == [] and response.draft_bundles == []
    assert repository.history()[0].article_count == 2


def test_create_epub_reports_missing_article_html(repository, queue_root: Path) -> None:
    add_pending_record(repository, "missing-html")
    queue = ArticleQueue(queue_root, repository=repository)

    with pytest.raises(ArticleContentMissingError, match="missing-html"):
        queue.create_epub(queue.pending())


def test_create_epub_reports_unreadable_article_html(
    monkeypatch: pytest.MonkeyPatch,
    repository,
    queue_root: Path,
) -> None:
    article_dir = queue_root / "pending" / "unreadable-html"
    article_dir.mkdir(parents=True)
    (article_dir / "article.html").write_text("<html><body>Text</body></html>")
    add_pending_record(repository, "unreadable-html")
    original_read_bytes = Path.read_bytes

    def read_bytes(path: Path) -> bytes:
        if path == article_dir / "article.html":
            raise PermissionError(path)
        return original_read_bytes(path)

    monkeypatch.setattr(Path, "read_bytes", read_bytes)
    queue = ArticleQueue(queue_root, repository=repository)

    with pytest.raises(ArticleContentMissingError, match="unreadable-html"):
        queue.create_epub(queue.pending())


@pytest.mark.parametrize("image_state", ["missing", "unreadable"])
def test_create_epub_reports_missing_or_unreadable_local_image(
    monkeypatch: pytest.MonkeyPatch,
    repository,
    queue_root: Path,
    image_state: str,
) -> None:
    article_dir = queue_root / "pending" / "broken-image"
    article_dir.mkdir(parents=True)
    (article_dir / "article.html").write_text(
        '<html><head><title>Image</title></head>'
        '<body><img src="images/example.png"></body></html>'
    )
    if image_state == "unreadable":
        image_path = article_dir / "images" / "example.png"
        image_path.parent.mkdir()
        image_path.write_bytes(b"image")
        original_read_bytes = Path.read_bytes

        def read_bytes(path: Path) -> bytes:
            if path == image_path:
                raise PermissionError(path)
            return original_read_bytes(path)

        monkeypatch.setattr(Path, "read_bytes", read_bytes)
    add_pending_record(repository, "broken-image")
    queue = ArticleQueue(queue_root, repository=repository)

    with pytest.raises(ArticleContentMissingError, match="broken-image"):
        queue.create_epub(queue.pending())


def test_create_epub_does_not_require_metadata_manifest(repository, queue_root: Path) -> None:
    article_dir = queue_root / "pending" / "without-manifest"
    article_dir.mkdir(parents=True)
    (article_dir / "article.html").write_text(
        "<html><head><title>Text</title></head><body>Text</body></html>"
    )
    add_pending_record(repository, "without-manifest")
    queue = ArticleQueue(queue_root, repository=repository)

    epub_path, _bundle_id = queue.create_epub(queue.pending())

    assert epub_path.is_file()
