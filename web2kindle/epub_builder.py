"""Build a Kindle publication from prepared article content."""

from __future__ import annotations

from hashlib import sha256
from pathlib import Path

from .epub_writer import EpubArticle, write_epub


def build_epub(
    *,
    output_directory: Path,
    bundle_id: str,
    title: str,
    filename_stem: str,
    articles: list[EpubArticle],
    article_identifiers: list[str],
) -> Path:
    """Serialize one immutable EPUB artifact for a selected article snapshot."""
    output_directory.mkdir(parents=True, exist_ok=True)
    output_path = output_directory / bundle_id / f"{filename_stem}.epub"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    publication_identifier = f"urn:sha256:{sha256(chr(10).join(article_identifiers).encode()).hexdigest()}"
    write_epub(
        output_path,
        title=title,
        language=articles[0].language or "en",
        identifier=publication_identifier,
        articles=articles,
    )
    return output_path
