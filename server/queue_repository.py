from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import urlsplit
import uuid

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session, selectinload, sessionmaker

from .models import ArticleRecord, DeliveryJobRecord, DraftBundleRecord, SentBundleRecord, SendStateRecord

@dataclass(frozen=True, slots=True)
class ArticleDTO:
    identifier: str
    title: str
    language: str
    source_url: str
    source_host: str | None
    captured_at: str
    directory: Path | None = None
    queued_for_send_at: str | None = None
    sending_at: str | None = None
    send_error: str | None = None


@dataclass(frozen=True, slots=True)
class DraftBundleDTO:
    bundle_id: str
    created_at: str
    title: str | None
    articles: list[ArticleDTO]

    @property
    def article_count(self) -> int:
        return len(self.articles)


@dataclass(frozen=True, slots=True)
class SentBundleDTO:
    bundle_id: str
    sent_at: str
    articles: list[ArticleDTO]
    title: str | None = None

    @property
    def article_count(self) -> int:
        return len(self.articles)


@dataclass(frozen=True, slots=True)
class QueueResponse:
    article_count: int
    draft_bundles: list[DraftBundleDTO]
    ungrouped_articles: list[ArticleDTO]
    to_send_articles: list[ArticleDTO] = field(default_factory=list)
    delivery_articles: list[ArticleDTO] = field(default_factory=list)


def canonical_utc(value: str | datetime | None = None) -> str:
    if value is None:
        moment = datetime.now(UTC)
    elif isinstance(value, datetime):
        moment = value
    else:
        text = value.strip()
        if text.endswith("Z"):
            text = f"{text[:-1]}+00:00"
        moment = datetime.fromisoformat(text)
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment.astimezone(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def source_host(source_url: str) -> str | None:
    host = urlsplit(source_url).hostname
    return host.lower() if host else None


class QueueRepository:
    def __init__(self, session_factory: sessionmaker[Session], root: str | Path) -> None:
        self.session_factory = session_factory
        self.root = Path(root)

    @property
    def pending_directory(self) -> Path:
        return self.root / "pending"

    @property
    def sent_directory(self) -> Path:
        return self.root / "sent"

    def pending_articles(self) -> QueueResponse:
        return self.get_queue_response()

    def get_queue_response(self) -> QueueResponse:
        with self.session_factory() as session:
            # Get total article count
            article_count = session.scalar(
                select(func.count())
                .select_from(ArticleRecord)
                .where(ArticleRecord.sent_bundle_id.is_(None))
            ) or 0
            
            # Get draft bundles ordered by created_at, id
            draft_bundles = session.scalars(
                select(DraftBundleRecord)
                .options(selectinload(DraftBundleRecord.articles))
                .order_by(DraftBundleRecord.created_at.desc(), DraftBundleRecord.id.desc())
            ).all()
            
            draft_bundle_dtos = []
            for bundle in draft_bundles:
                article_dtos = [
                    self._article_dto(article, self.pending_directory / article.id)
                    for article in sorted(
                        bundle.articles,
                        key=lambda item: (
                        item.reading_position if item.reading_position is not None else 1_000_000,
                        item.captured_at,
                        item.id,
                    ),
                    )
                ]
                
                draft_bundle_dtos.append(
                    DraftBundleDTO(
                        bundle_id=bundle.id,
                        created_at=bundle.created_at,
                        title=bundle.title,
                        articles=article_dtos,
                    )
                )
            
            # Get ungrouped articles ordered by captured_at, id
            ungrouped_articles = session.scalars(
                select(ArticleRecord)
                .where(ArticleRecord.sent_bundle_id.is_(None))
                .where(ArticleRecord.draft_bundle_id.is_(None))
                .order_by(ArticleRecord.captured_at, ArticleRecord.id)
            ).all()
            
            jobs = {
                job.article_id: job
                for job in session.scalars(select(DeliveryJobRecord))
            }
            ungrouped_article_dtos = [
                self._article_dto(article, self.pending_directory / article.id, jobs.get(article.id))
                for article in ungrouped_articles
            ]
            delivering = [
                article for article in ungrouped_article_dtos
                if jobs.get(article.identifier) and jobs[article.identifier].status != "staged"
            ]
            staged = [article for article in ungrouped_article_dtos if article not in delivering]
            to_send = sorted(
                (article for article in staged if article.queued_for_send_at),
                key=lambda article: (article.queued_for_send_at, article.identifier),
            )
            return QueueResponse(
                article_count=article_count,
                draft_bundles=draft_bundle_dtos,
                ungrouped_articles=[article for article in reversed(staged) if not article.queued_for_send_at],
                to_send_articles=to_send,
                delivery_articles=delivering,
            )

    def next_send_at(self) -> str | None:
        with self.session_factory() as session:
            state = session.get(SendStateRecord, 1)
            return state.next_send_at if state else None

    def individual_delivery_ids(self) -> list[str]:
        with self.session_factory() as session:
            return list(session.scalars(
                select(DeliveryJobRecord.article_id)
                .where(DeliveryJobRecord.status.in_(("ready", "sending")))
                .order_by(DeliveryJobRecord.requested_at, DeliveryJobRecord.article_id)
            ))

    def start_individual_deliveries(self) -> int:
        with self.session_factory() as session, session.begin():
            jobs = session.scalars(
                select(DeliveryJobRecord).where(DeliveryJobRecord.status == "staged")
            ).all()
            for job in jobs:
                job.status = "ready"
            return len(jobs)

    def finish_individual_delivery(self, identifier: str) -> None:
        with self.session_factory() as session, session.begin():
            session.execute(delete(DeliveryJobRecord).where(
                DeliveryJobRecord.article_id == identifier,
            ))

    def set_cooldown(self, until: str, *, rate_limited: bool = False, reset: bool = False) -> int:
        with self.session_factory() as session, session.begin():
            state = session.get(SendStateRecord, 1)
            if state is None:
                state = SendStateRecord(id=1, rate_limit_attempts=0)
                session.add(state)
            state.rate_limit_attempts = 0 if reset else state.rate_limit_attempts + int(rate_limited)
            state.next_send_at = max(state.next_send_at or until, until)
            return state.rate_limit_attempts

    def rate_limit_attempts(self) -> int:
        with self.session_factory() as session:
            state = session.get(SendStateRecord, 1)
            return state.rate_limit_attempts if state else 0

    def mark_sending(self, article_ids: list[str]) -> None:
        with self.session_factory() as session, session.begin():
            session.execute(update(DeliveryJobRecord).where(DeliveryJobRecord.article_id.in_(article_ids)).values(
                status="sending", error=None,
            ))

    def finish_attempt(self, article_ids: list[str], error: str | None) -> None:
        with self.session_factory() as session, session.begin():
            session.execute(update(DeliveryJobRecord).where(DeliveryJobRecord.article_id.in_(article_ids)).values(
                status="failed" if error else "ready", error=error,
            ))

    def recover_interrupted_sends(self) -> None:
        with self.session_factory() as session, session.begin():
            session.execute(update(DeliveryJobRecord).where(DeliveryJobRecord.status == "sending").values(
                status="failed",
                error="Delivery was interrupted. Check Gmail before retrying to avoid a duplicate.",
            ))

    def history(self) -> list[SentBundleDTO]:
        with self.session_factory() as session:
            bundles = session.scalars(
                select(SentBundleRecord)
                .options(selectinload(SentBundleRecord.articles))
                .order_by(SentBundleRecord.sent_at.desc(), SentBundleRecord.id.desc())
            ).all()
            return [
                SentBundleDTO(
                    bundle_id=bundle.id,
                    sent_at=bundle.sent_at,
                    title=bundle.title,
                    articles=[
                        self._article_dto(
                            article,
                            self.sent_directory / bundle.id / article.id,
                        )
                        for article in sorted(
                            bundle.articles,
                            key=lambda item: (
                                item.reading_position if item.reading_position is not None else 1_000_000,
                                item.captured_at,
                                item.id,
                            ),
                        )
                    ],
                )
                for bundle in bundles
            ]

    def upsert_pending(self, article: ArticleDTO) -> None:
        with self.session_factory() as session, session.begin():
            self._upsert_article(session, article, sent_bundle_id=None)

    def snapshot_pending(self) -> list[ArticleDTO]:
        return self.pending_articles()

    def finalize_sent(
        self,
        *,
        bundle_id: str,
        sent_at: str | datetime,
        articles: list[ArticleDTO],
        title: str | None = None,
    ) -> None:
        if not articles:
            raise ValueError("Cannot create a sent bundle without articles")
        with self.session_factory() as session, session.begin():
            session.execute(delete(DeliveryJobRecord).where(
                DeliveryJobRecord.article_id.in_([article.identifier for article in articles]),
            ))
            bundle = session.get(SentBundleRecord, bundle_id)
            if bundle is None:
                session.add(
                    SentBundleRecord(
                        id=bundle_id, sent_at=canonical_utc(sent_at), title=title
                    )
                )
            else:
                bundle.sent_at = canonical_utc(sent_at)
                if title is not None:
                    bundle.title = title
            affected_draft_bundle_ids: set[str] = set()
            for position, article in enumerate(articles):
                self._upsert_article(
                    session, article, sent_bundle_id=bundle_id, reading_position=position
                )
                row = session.get(ArticleRecord, article.identifier)
                if row is not None and row.draft_bundle_id is not None:
                    affected_draft_bundle_ids.add(row.draft_bundle_id)
                    row.draft_bundle_id = None
                    row.reading_position = position
            # Sending removes articles from their draft bundles. Empty draft
            # bundles remain available as reusable destinations.
            for draft_bundle_id in affected_draft_bundle_ids:
                self._compact_bundle_positions(session, draft_bundle_id)

    def create_draft_bundle(self, *, title: str | None, article_ids: list[str]) -> DraftBundleDTO:
        with self.session_factory() as session:
            bundle_id = f"draft-{uuid.uuid4().hex}"
            bundle = DraftBundleRecord(id=bundle_id, title=title, created_at=canonical_utc())
            session.add(bundle)

            articles = session.scalars(
                select(ArticleRecord)
                .where(ArticleRecord.id.in_(article_ids))
                .where(ArticleRecord.sent_bundle_id.is_(None))
                .where(~ArticleRecord.id.in_(select(DeliveryJobRecord.article_id).where(DeliveryJobRecord.status == "sending")))
            ).all()

            if len(articles) != len(article_ids):
                raise ValueError("Some articles are not pending or do not exist")

            # Preserve the submitted order for reading positions.
            by_id = {article.id: article for article in articles}
            ordered_articles = [by_id[identifier] for identifier in article_ids]

            for i, article in enumerate(ordered_articles):
                session.execute(delete(DeliveryJobRecord).where(DeliveryJobRecord.article_id == article.id))
                article.draft_bundle_id = bundle_id
                article.reading_position = i

            session.commit()
            return self.get_draft_bundle(bundle_id)

    def get_draft_bundle(self, bundle_id: str) -> DraftBundleDTO | None:
        with self.session_factory() as session:
            bundle = session.scalars(
                select(DraftBundleRecord)
                .options(selectinload(DraftBundleRecord.articles))
                .where(DraftBundleRecord.id == bundle_id)
            ).first()
            
            if bundle is None:
                return None
            
            article_dtos = [
                self._article_dto(article, self.pending_directory / article.id)
                for article in sorted(
                    bundle.articles,
                    key=lambda item: (
                        item.reading_position if item.reading_position is not None else 1_000_000,
                        item.captured_at,
                        item.id,
                    ),
                )
            ]
            
            return DraftBundleDTO(
                bundle_id=bundle.id,
                created_at=bundle.created_at,
                title=bundle.title,
                articles=article_dtos,
            )

    def update_draft_bundle_title(self, bundle_id: str, title: str | None) -> DraftBundleDTO | None:
        with self.session_factory() as session:
            bundle = session.get(DraftBundleRecord, bundle_id)
            if bundle is None:
                return None
            
            bundle.title = title
            session.commit()
            
            # Return the updated DTO
            return self.get_draft_bundle(bundle_id)

    def delete_draft_bundle(self, bundle_id: str) -> bool:
        with self.session_factory() as session:
            bundle = session.get(DraftBundleRecord, bundle_id)
            if bundle is None:
                return False

            articles = session.scalars(
                select(ArticleRecord).where(ArticleRecord.draft_bundle_id == bundle_id)
            ).all()

            sending_ids = set(session.scalars(select(DeliveryJobRecord.article_id).where(DeliveryJobRecord.status == "sending")))
            if any(article.id in sending_ids for article in articles):
                raise ValueError("Articles in this bundle are being sent")

            for article in articles:
                article.draft_bundle_id = None
                article.reading_position = None
                session.execute(delete(DeliveryJobRecord).where(DeliveryJobRecord.article_id == article.id))

            session.delete(bundle)
            session.commit()
            return True

    def delete_pending_article(self, identifier: str, remove_content) -> bool:
        """Remove a pending record only after its content has been safely staged."""
        with self.session_factory() as session:
            article = session.get(ArticleRecord, identifier)
            if article is None:
                return False
            if article.sent_bundle_id is not None:
                raise ValueError("Sent articles cannot be deleted")
            job = session.get(DeliveryJobRecord, identifier)
            if job and job.status == "sending":
                raise ValueError("Article is being sent")
            bundle_id = article.draft_bundle_id
            with remove_content():
                if job:
                    session.delete(job)
                session.delete(article)
                session.flush()
                if bundle_id:
                    self._compact_bundle_positions(session, bundle_id)
                session.commit()
            return True

    def article_exists(self, identifier: str) -> bool:
        with self.session_factory() as session:
            return session.get(ArticleRecord, identifier) is not None

    def delete_empty_draft_bundles(self) -> list[str]:
        with self.session_factory() as session, session.begin():
            deleted_ids = session.scalars(
                delete(DraftBundleRecord)
                .where(~DraftBundleRecord.articles.any())
                .returning(DraftBundleRecord.id)
            ).all()
            return sorted(deleted_ids)

    def move_articles_to_bundle(
        self,
        article_ids: list[str],
        bundle_id: str,
        *,
        position: int | None = None,
    ) -> DraftBundleDTO | None:
        with self.session_factory() as session:
            bundle = session.get(DraftBundleRecord, bundle_id)
            if bundle is None:
                return None

            articles = session.scalars(
                select(ArticleRecord)
                .where(ArticleRecord.id.in_(article_ids))
                .where(ArticleRecord.sent_bundle_id.is_(None))
                .where(~ArticleRecord.id.in_(select(DeliveryJobRecord.article_id).where(DeliveryJobRecord.status == "sending")))
            ).all()

            if len(articles) != len(article_ids):
                raise ValueError("Some articles are not pending or do not exist")

            source_bundle_ids = {
                article.draft_bundle_id for article in articles if article.draft_bundle_id is not None
            }

            # Compact existing members of the target bundle first.
            existing = session.scalars(
                select(ArticleRecord)
                .where(ArticleRecord.draft_bundle_id == bundle_id)
                .where(ArticleRecord.id.not_in(article_ids))
                .order_by(ArticleRecord.reading_position, ArticleRecord.captured_at, ArticleRecord.id)
            ).all()

            # Preserve submitted order and insert atomically at the requested
            # position. A stale position past the end safely becomes an append.
            by_id = {article.id: article for article in articles}
            ordered_articles = [by_id[identifier] for identifier in article_ids]
            insertion_position = (
                len(existing)
                if position is None
                else min(max(position, 0), len(existing))
            )
            ordered_target = [
                *existing[:insertion_position],
                *ordered_articles,
                *existing[insertion_position:],
            ]

            for i, article in enumerate(ordered_target):
                session.execute(delete(DeliveryJobRecord).where(DeliveryJobRecord.article_id == article.id))
                article.draft_bundle_id = bundle_id
                article.reading_position = i
            session.flush()

            # Compact positions in affected source bundles.
            for source_bundle_id in source_bundle_ids:
                if source_bundle_id != bundle_id:
                    self._compact_bundle_positions(session, source_bundle_id)

            session.commit()
            return self.get_draft_bundle(bundle_id)

    def ungroup_articles(self, article_ids: list[str], *, to_send: bool = False) -> None:
        with self.session_factory() as session:
            articles = session.scalars(
                select(ArticleRecord)
                .where(ArticleRecord.id.in_(article_ids))
                .where(ArticleRecord.sent_bundle_id.is_(None))
                .where(~ArticleRecord.id.in_(select(DeliveryJobRecord.article_id).where(DeliveryJobRecord.status == "sending")))
            ).all()

            if len(articles) != len(article_ids):
                raise ValueError("Some articles are not pending or do not exist")

            bundle_ids = {
                article.draft_bundle_id for article in articles if article.draft_bundle_id is not None
            }

            for article in articles:
                article.draft_bundle_id = None
                article.reading_position = None
                if to_send:
                    job = session.get(DeliveryJobRecord, article.id)
                    if job is None:
                        session.add(DeliveryJobRecord(
                            article_id=article.id, requested_at=canonical_utc(), status="staged",
                        ))
                    else:
                        job.status = "staged"
                        job.error = None
                else:
                    session.execute(delete(DeliveryJobRecord).where(DeliveryJobRecord.article_id == article.id))
            session.flush()

            for bundle_id in bundle_ids:
                self._compact_bundle_positions(session, bundle_id)

            session.commit()

    def update_bundle_order(self, bundle_id: str, article_ids: list[str]) -> DraftBundleDTO | None:
        with self.session_factory() as session:
            bundle = session.get(DraftBundleRecord, bundle_id)
            if bundle is None:
                return None

            all_articles = session.scalars(
                select(ArticleRecord).where(ArticleRecord.draft_bundle_id == bundle_id)
            ).all()

            if {article.id for article in all_articles} != set(article_ids):
                raise ValueError(
                    "Stale ordering: article IDs do not match current bundle membership"
                )

            article_map = {article.id: article for article in all_articles}
            for i, article_id in enumerate(article_ids):
                article_map[article_id].reading_position = i

            session.commit()
            return self.get_draft_bundle(bundle_id)

    def _compact_bundle_positions(self, session: Session, bundle_id: str) -> None:
        """Compact reading positions in a bundle to be consecutive starting from 0."""
        articles = session.scalars(
            select(ArticleRecord)
            .where(ArticleRecord.draft_bundle_id == bundle_id)
            .order_by(ArticleRecord.reading_position, ArticleRecord.captured_at, ArticleRecord.id)
        ).all()
        
        for i, article in enumerate(articles):
            article.reading_position = i

    @staticmethod
    def _article_dto(
        row: ArticleRecord, directory: Path | None, job: DeliveryJobRecord | None = None,
    ) -> ArticleDTO:
        return ArticleDTO(
            identifier=row.id,
            title=row.title,
            language=row.language,
            source_url=row.source_url,
            source_host=row.source_host,
            captured_at=row.captured_at,
            directory=directory,
            queued_for_send_at=job.requested_at if job and job.status == "staged" else None,
            sending_at=job.requested_at if job and job.status == "sending" else None,
            send_error=job.error if job else None,
        )

    @staticmethod
    def _upsert_article(
        session: Session,
        article: ArticleDTO,
        *,
        sent_bundle_id: str | None,
        reading_position: int | None = None,
    ) -> None:
        row = session.get(ArticleRecord, article.identifier)
        if row is None:
            row = ArticleRecord(id=article.identifier)
            session.add(row)
        row.title = article.title.strip() or "Article"
        row.language = article.language.strip() or "en"
        row.source_url = article.source_url.strip() or "about:blank"
        row.source_host = source_host(row.source_url)
        row.captured_at = canonical_utc(article.captured_at)
        if sent_bundle_id is not None:
            session.execute(delete(DeliveryJobRecord).where(DeliveryJobRecord.article_id == article.identifier))
        row.sent_bundle_id = sent_bundle_id
        if reading_position is not None:
            row.reading_position = reading_position
