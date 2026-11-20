"""Server adapter that coordinates queue records with captured content."""

from contextlib import contextmanager
from datetime import datetime
import re
import shutil
from pathlib import Path

from web2kindle.content_store import ContentStore, QUEUE_DIRECTORY, QueuedArticle

from .queue_repository import ArticleDTO, QueueRepository, canonical_utc


class ArticleQueue:
    """Keep SQLite queue state in sync with the filesystem content store."""

    def __init__(
        self,
        root: str | Path = QUEUE_DIRECTORY,
        repository: QueueRepository | None = None,
    ) -> None:
        self.content_store = ContentStore(root)
        self.repository = repository

    @property
    def epub_directory(self) -> Path:
        return self.content_store.epub_directory

    def add(self, document: str | bytes, url: str) -> QueuedArticle:
        article = self.content_store.add(document, url)
        if self.repository is not None:
            self.repository.upsert_pending(self.to_dto(article))
        return article

    def recover_deletions(self) -> None:
        """Restore uncommitted removals and finish committed cleanup after a restart."""
        trash = self.content_store.root / "deleting"
        if not trash.exists() or self.repository is None:
            return
        if trash.is_symlink() or self.content_store.pending_directory.is_symlink():
            raise OSError("Unsafe content store directory")
        for path in trash.iterdir():
            if not re.fullmatch(r"[A-Za-z0-9_-]+", path.name) or path.is_symlink() or not path.is_dir():
                continue
            destination = self.content_store.pending_directory / path.name
            if self.repository.article_exists(path.name):
                if not destination.exists():
                    path.rename(destination)
            else:
                shutil.rmtree(path)

    @contextmanager
    def stage_deletion(self, identifier: str):
        if not re.fullmatch(r"[A-Za-z0-9_-]+", identifier):
            raise ValueError("Invalid article identifier")
        pending = self.content_store.pending_directory
        source = pending / identifier
        trash = self.content_store.root / "deleting"
        trash.mkdir(exist_ok=True)
        if trash.is_symlink() or pending.is_symlink():
            raise OSError("Unsafe content store directory")
        staged = trash / identifier
        if source.is_symlink() or staged.exists() or staged.is_symlink():
            raise OSError("Unsafe or unfinished article deletion")
        moved = source.exists()
        if moved:
            source.rename(staged)
        try:
            yield
        except BaseException:
            if moved:
                staged.rename(source)
            raise
        else:
            if moved:
                shutil.rmtree(staged, ignore_errors=True)

    def pending(self) -> list[QueuedArticle]:
        if self.repository is None:
            return self.content_store.pending()
        response = self.repository.pending_articles()
        articles = [
            article
            for bundle in response.draft_bundles
            for article in bundle.articles
        ] + [
            *response.ungrouped_articles,
            *response.to_send_articles,
            *response.delivery_articles,
        ]
        return [self.from_dto(article) for article in articles]

    def create_epub(
        self,
        queued_articles: list[QueuedArticle],
        title: str | None = None,
        bundle_id: str | None = None,
    ) -> tuple[Path, str]:
        return self.content_store.create_epub(queued_articles, title, bundle_id)

    def mark_sent(
        self,
        queued_articles: list[QueuedArticle],
        bundle_id: str,
        sent_at: str | datetime | None = None,
        title: str | None = None,
    ) -> None:
        if self.repository is not None:
            self.repository.finalize_sent(
                bundle_id=bundle_id,
                sent_at=sent_at or canonical_utc(),
                articles=[self.to_dto(article) for article in queued_articles],
                title=title,
            )
        self.content_store.archive_sent(queued_articles, bundle_id)

    def from_dto(self, article: ArticleDTO) -> QueuedArticle:
        directory = article.directory or self.content_store.pending_directory / article.identifier
        return QueuedArticle(
            identifier=article.identifier,
            title=article.title,
            language=article.language,
            source_url=article.source_url,
            source_host=article.source_host,
            captured_at=article.captured_at,
            directory=directory,
        )

    @staticmethod
    def to_dto(article: QueuedArticle) -> ArticleDTO:
        return ArticleDTO(
            identifier=article.identifier,
            title=article.title,
            language=article.language,
            source_url=article.source_url,
            source_host=article.source_host,
            captured_at=article.captured_at,
            directory=article.directory,
        )
