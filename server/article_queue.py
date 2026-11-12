"""Server adapter that coordinates queue records with captured content."""

from datetime import datetime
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

    def remove(self, identifier: str) -> bool:
        if self.repository is None or not self.repository.delete_pending_article(identifier):
            return False
        self.content_store.discard(identifier)
        return True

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
