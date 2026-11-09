from __future__ import annotations

import json
import logging
import random
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from threading import Lock

from googleapiclient.errors import HttpError

from web2kindle.article_queue import (
    ArticleContentMissingError,
    ArticleQueue,
    collection_title,
)
from web2kindle.queue_repository import ArticleDTO, QueueRepository, canonical_utc

logger = logging.getLogger("web2kindle.server.api")


class QueueSendError(Exception):
    def __init__(self, code: str, detail: str) -> None:
        super().__init__(detail)
        self.code = code
        self.detail = detail


@dataclass(frozen=True, slots=True)
class QueueSendResult:
    status: str
    article_count: int
    bundle_id: str | None
    sent_at: str | None
    title: str | None


@dataclass(frozen=True, slots=True)
class _QueueSnapshot:
    articles: list[ArticleDTO]
    title: str


class QueueSender:
    def __init__(
        self,
        *,
        repository: QueueRepository,
        article_queue: ArticleQueue,
        kindle_sender: Callable[[str], str],
        simulate_send: bool,
        simulated_send_log: Path,
        send_lock: Lock,
        queue_lock: Lock | None = None,
        send_interval_seconds: float = 60,
        now: Callable[[], datetime] = lambda: datetime.now(UTC),
    ) -> None:
        self._repository = repository
        self._article_queue = article_queue
        self._kindle_sender = kindle_sender
        self._simulate_send = simulate_send
        self._simulated_send_log = simulated_send_log
        self._send_lock = send_lock
        self._queue_lock = queue_lock if queue_lock is not None else Lock()
        self._interval = send_interval_seconds
        self._now = now

    def send(
        self,
        *,
        article_id: str | None = None,
        draft_bundle_id: str | None = None,
        only_delivery: bool = False,
    ) -> QueueSendResult:
        if not self._send_lock.acquire(blocking=False):
            raise QueueSendError("send_in_progress", "A queue send is already running")

        articles: list[ArticleDTO] = []
        try:
            next_send = self._repository.next_send_at()
            if next_send and next_send > canonical_utc(self._now()):
                raise QueueSendError("send_cooldown", f"Next send is available at {next_send}")
            with self._queue_lock:
                snapshot = self._resolve_snapshot(article_id, draft_bundle_id)
                if only_delivery and (article_id not in self._repository.individual_delivery_ids() or snapshot.articles[0].send_error):
                    return QueueSendResult("empty", 0, None, None, None)
                articles = snapshot.articles
                self._repository.mark_sending([article.identifier for article in articles])
            sent_moment = self._now()
            sent_at = canonical_utc(sent_moment)
            final_title = snapshot.title or collection_title(sent_moment)
            if self._simulate_send:
                result = self._simulate(articles, sent_moment, sent_at, final_title)
            else:
                result = self._deliver(articles, title=final_title)
            self._repository.set_cooldown(
                self._cooldown_at(self._interval), reset=True,
            )
            return result
        except QueueSendError as exc:
            if articles:
                self._repository.finish_attempt(
                    [article.identifier for article in articles],
                    None if exc.code == "send_rate_limited" else exc.detail,
                )
            raise
        except Exception as exc:
            if articles:
                self._repository.finish_attempt(
                    [article.identifier for article in articles],
                    "Delivery may have completed. Check Gmail before retrying to avoid a duplicate.",
                )
            raise QueueSendError("send_failed", "Delivery interrupted; check Gmail before retrying") from exc
        finally:
            self._send_lock.release()

    def _cooldown_at(self, seconds: float) -> str:
        until = self._now() + timedelta(seconds=seconds)
        if seconds > 0 and until.microsecond:
            until += timedelta(seconds=1)
        return canonical_utc(until)

    @property
    def pending_individual_sends(self) -> int:
        return len(self._repository.individual_delivery_ids())

    def start_individual_sends(self) -> QueueSendResult:
        """Send only the ready articles present when the user clicks Send articles."""
        with self._queue_lock:
            count = self._repository.start_individual_deliveries()
            return QueueSendResult("started" if count else "empty", count, None, None, None)

    def send_next(self) -> None:
        """Advance a user-started batch, respecting the shared cooldown."""
        pending = self._repository.individual_delivery_ids()
        if not pending:
            return
        identifier = pending[0]
        try:
            self.send(article_id=identifier, only_delivery=True)
        except QueueSendError as exc:
            if exc.code in {"send_cooldown", "send_in_progress", "send_rate_limited"}:
                return
            logger.warning("Individual delivery stopped for article %s: %s", identifier, exc.detail)
            if exc.code != "article_not_pending":
                return
        self._repository.finish_individual_delivery(identifier)

    def _resolve_snapshot(
        self,
        article_id: str | None,
        draft_bundle_id: str | None,
    ) -> _QueueSnapshot:
        if (article_id is None) == (draft_bundle_id is None):
            raise QueueSendError(
                "invalid_send_target",
                "Provide exactly one of article_id or draft_bundle_id",
            )

        response = self._repository.pending_articles()
        if article_id is not None:
            articles = [
                article
                for article in [*response.ungrouped_articles, *response.to_send_articles, *response.delivery_articles]
                if article.identifier == article_id
            ]
            if not articles:
                articles = [
                    article
                    for bundle in response.draft_bundles
                    for article in bundle.articles
                    if article.identifier == article_id
                ]
            if articles:
                return _QueueSnapshot(articles, articles[0].title)
            raise QueueSendError(
                "article_not_pending",
                f"Article is not pending: {article_id}",
            )

        bundle = next(
            (bundle for bundle in response.draft_bundles if bundle.bundle_id == draft_bundle_id),
            None,
        )
        if bundle is None or not bundle.articles:
            raise QueueSendError(
                "draft_bundle_missing",
                f"Draft bundle not found: {draft_bundle_id}",
            )

        if len(bundle.articles) == 1:
            title = bundle.articles[0].title
        else:
            title = (bundle.title or "").strip()
        return _QueueSnapshot(list(bundle.articles), title)

    def _simulate(
        self,
        articles: list[ArticleDTO],
        sent_moment: datetime,
        sent_at: str,
        title: str,
    ) -> QueueSendResult:
        bundle_id = sent_moment.strftime("%Y%m%dT%H%M%S%fZ")
        with self._queue_lock:
            self._repository.finalize_sent(
                bundle_id=bundle_id,
                sent_at=sent_at,
                articles=articles,
                title=title,
            )
        record = {
            "sent_at": sent_at,
            "bundle_id": bundle_id,
            "title": title,
            "article_count": len(articles),
            "articles": [
                {
                    "identifier": article.identifier,
                    "title": article.title,
                    "source_url": article.source_url,
                }
                for article in articles
            ],
        }
        try:
            with self._simulated_send_log.open("a", encoding="utf-8") as log_file:
                log_file.write(json.dumps(record, ensure_ascii=False) + "\n")
        except OSError:
            # SQLite already committed the send. A debug-log failure must not
            # report it as failed and invite a retry of a completed operation.
            logger.exception("Could not append simulated send to %s", self._simulated_send_log)
        logger.warning(
            "Simulated send in SQLite: bundle=%s articles=%d",
            bundle_id,
            len(articles),
        )
        return QueueSendResult("sent", len(articles), bundle_id, sent_at, title)

    def _deliver(
        self,
        articles: list[ArticleDTO],
        *,
        title: str,
    ) -> QueueSendResult:
        queued_articles = [self._article_queue._from_dto(article) for article in articles]
        try:
            epub_path, bundle_id = self._article_queue.create_epub(
                queued_articles,
                title=title or None,
            )
        except ArticleContentMissingError as exc:
            logger.warning(
                "Cannot send because article content is unavailable: article=%s",
                exc.article_identifier,
            )
            raise QueueSendError("article_content_missing", str(exc)) from exc

        # Persist pacing before contacting Gmail, including uncertain outcomes.
        self._repository.set_cooldown(self._cooldown_at(self._interval))
        try:
            self._kindle_sender(str(epub_path))
        except HttpError as exc:
            reasons = set()
            try:
                payload = json.loads(exc.content)
                reasons = {item.get("reason") for item in payload.get("error", {}).get("errors", [])}
            except (ValueError, TypeError, AttributeError):
                pass
            if exc.resp.status == 429 or (exc.resp.status == 403 and reasons & {
                "rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded",
            }):
                attempts = self._repository.rate_limit_attempts()
                delay = max(self._interval, min(3600, 60 * 2 ** min(attempts, 6))) + random.uniform(0, 10)
                until = self._now() + timedelta(seconds=delay)
                retry_after = exc.resp.get("retry-after")
                if retry_after:
                    try:
                        until = max(until, self._now() + timedelta(seconds=float(retry_after)))
                    except ValueError:
                        try:
                            until = max(until, parsedate_to_datetime(retry_after))
                        except (ValueError, TypeError):
                            pass
                self._repository.set_cooldown(canonical_utc(until), rate_limited=True)
                raise QueueSendError("send_rate_limited", "Gmail rate limit reached; delivery will retry after cooldown") from exc
            detail = (
                "Delivery may have completed. Check Gmail before retrying to avoid a duplicate."
                if exc.resp.status >= 500 else
                f"Gmail rejected delivery (HTTP {exc.resp.status}); retry after resolving the error"
            )
            raise QueueSendError("send_failed", detail) from exc
        except Exception as exc:
            logger.exception("Kindle delivery failed; pending articles were preserved")
            raise QueueSendError(
                "send_failed",
                "Delivery may have completed. Check Gmail before retrying to avoid a duplicate.",
            ) from exc

        sent_at = canonical_utc(self._now())
        with self._queue_lock:
            self._article_queue.mark_sent(
                queued_articles,
                bundle_id,
                sent_at=sent_at,
                title=title,
            )
        logger.info(
            "Sent articles: bundle=%s articles=%d epub=%s",
            bundle_id,
            len(articles),
            epub_path,
        )
        return QueueSendResult("sent", len(articles), bundle_id, sent_at, title)
