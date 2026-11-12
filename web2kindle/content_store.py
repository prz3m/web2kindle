import json
import logging
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from shutil import rmtree
from urllib.parse import unquote, urlsplit
from uuid import uuid4

from bs4 import BeautifulSoup

from .capture import DOCUMENTS_DIR, Converter
from .epub_writer import EpubArticle, EpubImage
from .epub_builder import build_epub

logger = logging.getLogger(__name__)


class ArticleContentMissingError(Exception):
    def __init__(self, article_identifier: str) -> None:
        self.article_identifier = article_identifier
        super().__init__(
            f"Article content is missing or unreadable: {article_identifier}"
        )


QUEUE_DIRECTORY = DOCUMENTS_DIR / "queue"


def collection_title(created_at: datetime) -> str:
    """Return the publication title for a queued collection."""
    return f"web2kindle — {created_at:%Y-%m-%d %H:%M UTC}"


def resolve_publication_title(
    queued_articles: list[QueuedArticle],
    bundle_title: str | None = None,
    created_at: datetime | None = None,
) -> str:
    """Resolve the publication title for a send.

    One article uses the article title; a multi-article bundle uses its custom
    title, or the timestamp-style collection title when untitled.
    """
    if not queued_articles:
        raise ValueError("Cannot resolve a title from an empty selection")
    if len(queued_articles) == 1:
        return queued_articles[0].title
    if bundle_title and bundle_title.strip():
        return bundle_title.strip()
    return collection_title(created_at or datetime.now(UTC))


def ascii_safe_filename(title: str, *, fallback: str = "web2kindle") -> str:
    """Produce an ASCII-safe basename from a title.

    Normalizes accents (NFKD, strip combining marks), replaces unsafe runs
    with ``_``, trims unsafe edges, limits the basename to 120 chars, and
    falls back when the result is empty.
    """
    import unicodedata

    decomposed = unicodedata.normalize("NFKD", title)
    ascii_text = "".join(char for char in decomposed if not unicodedata.combining(char))
    normalized = re.sub(r"[^A-Za-z0-9._-]+", "_", ascii_text).strip("_-. ")
    normalized = re.sub(r"_{2,}", "_", normalized).strip("_-. ")
    if not normalized:
        return fallback
    return normalized[:120].strip("_-. ") or fallback


@dataclass(frozen=True, slots=True)
class QueuedArticle:
    identifier: str
    title: str
    language: str
    source_url: str
    source_host: str | None
    captured_at: str
    directory: Path

    @property
    def html_path(self) -> Path:
        return self.directory / "article.html"


class ContentStore:
    """Persist captured article files and turn stored articles into EPUBs.

    Queue state belongs to the server; this module deliberately knows only
    about content on disk.
    """

    def __init__(self, root: str | Path = QUEUE_DIRECTORY) -> None:
        self.root = Path(root)
        self.pending_directory = self.root / "pending"
        self.sent_directory = self.root / "sent"
        self.staging_directory = self.root / ".staging"
        self.epub_directory = self.root / "epubs"

    def add(self, document: str | bytes, url: str) -> QueuedArticle:
        self._prepare_directories()
        captured_at = (
            datetime.now(UTC)
            .replace(microsecond=0)
            .isoformat()
            .replace("+00:00", "Z")
        )
        identifier = uuid4().hex
        staging_path = self.staging_directory / identifier
        pending_path = self.pending_directory / identifier

        try:
            converter = Converter(
                document=document,
                url=url,
                output_directory=staging_path,
            )
            prepared = converter.prepare()
            metadata = {
                "identifier": identifier,
                "title": prepared.title,
                "language": prepared.language,
                "source_url": prepared.source_url,
                "captured_at": captured_at,
            }
            (staging_path / "metadata.json").write_text(
                json.dumps(metadata, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            staging_path.replace(pending_path)
        except Exception:
            rmtree(staging_path, ignore_errors=True)
            raise

        article = self._load_article(pending_path)
        logger.info(
            "Added article to queue: id=%s title=%r url=%s",
            article.identifier,
            article.title,
            article.source_url,
        )
        return article

    def pending(self) -> list[QueuedArticle]:
        self._prepare_directories()
        articles = [
            self._load_article(path)
            for path in self.pending_directory.iterdir()
            if path.is_dir()
        ]
        return sorted(
            articles,
            key=lambda article: (article.captured_at, article.identifier),
        )

    def discard(self, identifier: str) -> None:
        rmtree(self.pending_directory / identifier, ignore_errors=True)

    def create_epub(
        self,
        queued_articles: list[QueuedArticle],
        title: str | None = None,
        bundle_id: str | None = None,
    ) -> tuple[Path, str]:
        if not queued_articles:
            raise ValueError("Cannot create an EPUB from an empty queue")

        self._prepare_directories()
        created_at = datetime.now(UTC)
        if bundle_id is None:
            bundle_id = created_at.strftime("%Y%m%dT%H%M%S%fZ")
        resolved_title = title or collection_title(created_at)
        slug = ascii_safe_filename(
            resolved_title,
            fallback="article" if len(queued_articles) == 1 else "web2kindle",
        )
        # Store under a per-bundle directory so same-named sends never collide;
        # the filename always carries the Kindle delivery prefix.
        filename = slug if slug.startswith("w2k_") else f"w2k_{slug}"
        output_path = build_epub(
            output_directory=self.epub_directory,
            bundle_id=bundle_id,
            title=resolved_title,
            filename_stem=filename,
            articles=[self._to_epub_article(article) for article in queued_articles],
            article_identifiers=[article.identifier for article in queued_articles],
        )
        return output_path, bundle_id

    def archive_sent(
        self,
        queued_articles: list[QueuedArticle],
        bundle_id: str,
    ) -> None:
        try:
            bundle_directory = self.sent_directory / bundle_id
            bundle_directory.mkdir(parents=True, exist_ok=True)
            for article in queued_articles:
                source_path = self.pending_directory / article.identifier
                if source_path.is_dir():
                    source_path.replace(bundle_directory / article.identifier)
        except OSError:
            logger.exception("Delivery recorded, but article files could not be archived: %s", bundle_id)
        logger.info(
            "Archived queued articles as sent: bundle=%s articles=%d",
            bundle_id,
            len(queued_articles),
        )

    def _to_epub_article(self, article: QueuedArticle) -> EpubArticle:
        try:
            html_document = article.html_path.read_bytes()
        except OSError as exc:
            raise ArticleContentMissingError(article.identifier) from exc
        soup = BeautifulSoup(html_document, "html.parser")
        article_archive_path = f"articles/{article.identifier}/article.xhtml"
        article_archive_directory = PurePosixPath(article_archive_path).parent
        images: dict[str, EpubImage] = {}

        for image_tag in soup.find_all("img"):
            source = image_tag.get("src")
            if not isinstance(source, str) or not source:
                continue
            parsed_source = urlsplit(source)
            if parsed_source.scheme or parsed_source.netloc:
                continue

            relative_source = unquote(parsed_source.path).lstrip("/")
            image_path = (article.directory / relative_source).resolve()
            if (
                not relative_source
                or not image_path.is_relative_to(article.directory.resolve())
                or not image_path.is_file()
            ):
                raise ArticleContentMissingError(article.identifier)

            archive_path = (
                article_archive_directory / PurePosixPath(relative_source)
            ).as_posix()
            try:
                images[archive_path] = EpubImage(
                    archive_path=archive_path,
                    media_type=Converter._image_media_type(image_path),
                    content=image_path.read_bytes(),
                )
            except (OSError, ValueError) as exc:
                raise ArticleContentMissingError(article.identifier) from exc

        return EpubArticle(
            archive_path=article_archive_path,
            title=article.title,
            language=article.language or "en",
            source_url=article.source_url,
            html_document=html_document,
            images=list(images.values()),
        )

    def _prepare_directories(self) -> None:
        self.pending_directory.mkdir(parents=True, exist_ok=True)
        self.sent_directory.mkdir(parents=True, exist_ok=True)
        self.staging_directory.mkdir(parents=True, exist_ok=True)
        self.epub_directory.mkdir(parents=True, exist_ok=True)

    @staticmethod
    def _load_article(directory: Path) -> QueuedArticle:
        metadata = json.loads(
            (directory / "metadata.json").read_text(encoding="utf-8")
        )
        return QueuedArticle(
            identifier=metadata["identifier"],
            title=metadata["title"],
            language=metadata["language"],
            source_url=metadata["source_url"],
            source_host=(
                host.lower() if (host := urlsplit(metadata["source_url"]).hostname) else None
            ),
            captured_at=metadata["captured_at"],
            directory=directory,
        )
