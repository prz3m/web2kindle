from __future__ import annotations

import argparse
import os
from collections.abc import Sequence
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import mkstemp

from .database import create_queue_engine, create_session_factory, initialize_database
from .models import DeliveryJobRecord, DraftBundleRecord
from .queue_repository import ArticleDTO, QueueRepository, canonical_utc


PENDING_ARTICLES = (
    ArticleDTO(
        "seed-pending-001",
        "A practical guide to building a calmer reading queue",
        "en",
        "https://reading.example.com/calm-queue",
        "reading.example.com",
        "2026-08-28T07:15:00Z",
    ),
    ArticleDTO(
        "seed-pending-002",
        "Designing reliable local-first tools without surprising their users",
        "en",
        "https://reading.example.com/local-first-tools",
        "reading.example.com",
        "2026-08-29T16:40:00Z",
    ),
    ArticleDTO(
        "seed-pending-003",
        "Zażółć gęślą jaźń: typografia i czytelność długich polskich tytułów",
        "pl",
        "https://typography.example.org/polish-titles",
        "typography.example.org",
        "2026-08-30T12:05:00Z",
    ),
    ArticleDTO(
        "seed-pending-004",
        "How urban trees cool city streets during summer heat",
        "en",
        "https://climate.example.net/urban-trees-and-summer-heat",
        "climate.example.net",
        "2026-09-01T09:20:00Z",
    ),
    ArticleDTO(
        "seed-pending-005",
        "Nocne czytanie i sztuka świadomego odpoczynku",
        "pl",
        "https://magazyn.example.pl/nocne-czytanie",
        "magazyn.example.pl",
        "2026-09-02T18:10:00Z",
    ),
    ArticleDTO(
        "seed-pending-006",
        "Cartografías del cielo: una guía para observar las estrellas",
        "es",
        "https://ciencia.example.es/guias/observar-las-estrellas",
        "ciencia.example.es",
        "2026-09-03T20:45:00Z",
    ),
)

SENT_BUNDLES = (
    (
        "20260831T183000000000Z",
        "2026-08-31T18:30:00Z",
        (
            ArticleDTO(
                "seed-sent-001",
                "Understanding deterministic interfaces",
                "en",
                "https://engineering.example.com/deterministic-interfaces",
                "engineering.example.com",
                "2026-08-27T06:30:00Z",
            ),
            ArticleDTO(
                "seed-sent-002",
                "Small databases, clear ownership",
                "en",
                "https://engineering.example.com/database-ownership",
                "engineering.example.com",
                "2026-08-27T07:45:00Z",
            ),
            ArticleDTO(
                "seed-sent-005",
                "Why maps are stories about the places we inhabit",
                "en",
                "https://geography.example.org/essays/maps-as-stories",
                "geography.example.org",
                "2026-08-28T09:25:00Z",
            ),
        ),
    ),
    (
        "20260829T101500000000Z",
        "2026-08-29T10:15:00Z",
        (
            ArticleDTO(
                "seed-sent-003",
                "Offline reading systems in practice",
                "en",
                "https://research.example.net/offline-reading",
                "research.example.net",
                "2026-08-25T15:00:00Z",
            ),
            ArticleDTO(
                "seed-sent-004",
                "Czytanie bez rozpraszania",
                "pl",
                "https://czytanie.example.pl/bez-rozpraszania",
                "czytanie.example.pl",
                "2026-08-26T11:10:00Z",
            ),
            ArticleDTO(
                "seed-sent-006",
                "Le retour des jardins partagés en ville",
                "fr",
                "https://societe.example.fr/villes/jardins-partages",
                "societe.example.fr",
                "2026-08-27T13:35:00Z",
            ),
        ),
    ),
)


ARTICLE_TOPICS = tuple(
    (article.title, article.language, article.source_host) for article in PENDING_ARTICLES
) + (
    ("Le retour des jardins partagés en ville", "fr", "societe.example.fr"),
    ("Small databases, clear ownership", "en", "engineering.example.com"),
    ("Why maps are stories about the places we inhabit", "en", "geography.example.org"),
    (
        "A field guide to keeping a personal reading collection useful over many years: "
        "organizing research, revisiting forgotten ideas, and making room for unexpected discoveries",
        "en",
        "research.example.net",
    ),
    ("Notes from an offline reading notebook", "en", None),
)

DRAFT_BUNDLES = (
    ("Next weekend", 0),
    ("One quick read", 1),
    ("Morning coffee", 3),
    ("Design and everyday tools", 5),
    (None, 0),
)


def _generated_article(identifier: str, number: int, captured_at: datetime) -> ArticleDTO:
    title, language, host = ARTICLE_TOPICS[(number - 1) % len(ARTICLE_TOPICS)]
    return ArticleDTO(
        identifier,
        f"{title} — {number:03d}",
        language,
        f"https://{host}/seed/{identifier}" if host else f"urn:seed:{identifier}",
        host,
        canonical_utc(captured_at),
    )


def populate_seed_data(repository: QueueRepository) -> None:
    pending = list(PENDING_ARTICLES)
    pending.extend(
        _generated_article(
            f"seed-pending-{number:03d}",
            number,
            datetime(2026, 9, 4, 8, tzinfo=UTC) + timedelta(hours=number - 7),
        )
        for number in range(7, 21)
    )
    for article in pending:
        repository.upsert_pending(article)

    # Fixed IDs and timestamps keep regenerated queue snapshots identical.
    # Leave the first 11 articles outside bundles for Inbox and To send.
    offset = 11
    for number, (title, count) in enumerate(DRAFT_BUNDLES, start=1):
        bundle_id = f"seed-draft-{number:03d}"
        with repository.session_factory() as session, session.begin():
            session.add(DraftBundleRecord(
                id=bundle_id,
                title=title,
                created_at=canonical_utc(datetime(2026, 9, 10, tzinfo=UTC) + timedelta(hours=number)),
            ))
        if count:
            repository.move_articles_to_bundle(
                [article.identifier for article in reversed(pending[offset:offset + count])],
                bundle_id,
            )
        offset += count

    # Include ready articles and a visible error in the individual-delivery pane.
    with repository.session_factory() as session, session.begin():
        for position, article in enumerate(pending[8:11]):
            session.add(DeliveryJobRecord(
                article_id=article.identifier,
                requested_at=canonical_utc(datetime(2026, 9, 11, 8, position, tzinfo=UTC)),
                status="failed" if position == 2 else "staged",
                error="Example delivery error. Retry or move back to Inbox." if position == 2 else None,
            ))

    for bundle_id, sent_at, articles in SENT_BUNDLES:
        repository.finalize_sent(
            bundle_id=bundle_id,
            sent_at=sent_at,
            articles=list(articles),
        )

    for index in range(18):
        sent_at = datetime(2026, 9, 1, 18, 30, tzinfo=UTC) + timedelta(days=index)
        count = (1, 3, 6, 10, 16, 24)[index % 6]
        repository.finalize_sent(
            bundle_id=sent_at.strftime("%Y%m%dT%H%M%S%fZ"),
            sent_at=sent_at,
            title=None if index % 4 == 0 else f"Reading journal · September {index + 1}",
            articles=[
                _generated_article(
                    f"seed-history-{index + 1:03d}-{position + 1:03d}",
                    index * 24 + position + 1,
                    sent_at - timedelta(days=2, minutes=position * 15),
                )
                for position in range(count)
            ],
        )


def generate_seed_database(database_file: str | Path, *, force: bool = False) -> Path:
    target = Path(database_file).expanduser().resolve()
    if target.exists() and not force:
        raise FileExistsError(f"Database already exists: {target}")

    target.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = mkstemp(
        prefix=f".{target.name}.",
        suffix=".tmp",
        dir=target.parent,
    )
    os.close(descriptor)
    temporary_path = Path(temporary_name)
    engine = None
    try:
        engine = create_queue_engine(database_file=temporary_path)
        initialize_database(engine)
        repository = QueueRepository(
            create_session_factory(engine),
            target.parent / ".unused-content-root",
        )
        populate_seed_data(repository)
        engine.dispose()
        engine = None
        temporary_path.replace(target)
    finally:
        if engine is not None:
            engine.dispose()
        temporary_path.unlink(missing_ok=True)
    return target


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description="Generate a fresh SQLite database with UI seed data."
    )
    parser.add_argument("database_file", type=Path)
    parser.add_argument(
        "--force",
        action="store_true",
        help="replace an existing database file",
    )
    args = parser.parse_args(argv)
    generated = generate_seed_database(args.database_file, force=args.force)
    print(f"Generated seed database: {generated}")


if __name__ == "__main__":
    main()
