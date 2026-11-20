from __future__ import annotations

from threading import Lock

from ..article_queue import ArticleQueue
from ..queue_repository import QueueRepository

from .delivery import QueueSendResult, QueueSender
from ..workflow_errors import (
    DeliveryArticleNotPending,
    DeliveryBundleMissing,
    DeliveryContentMissing,
    DeliveryCooldown,
    DeliveryInProgress,
    DeliveryRateLimited,
    DeliveryUncertain,
    QueueSendError,
    ArticleNotPending,
    ArticleNotFound,
    ContentUnavailable,
    DeliveryFailed,
    DraftBundleNotFound,
    InvalidDestination,
    SendCooldown,
    SendInProgress,
    SendRateLimited,
    StaleOrdering,
    WorkflowError,
)


_DELIVERY_ERRORS: dict[type[QueueSendError], type[WorkflowError]] = {
    DeliveryContentMissing: ContentUnavailable,
    DeliveryArticleNotPending: ArticleNotPending,
    DeliveryBundleMissing: DraftBundleNotFound,
    DeliveryInProgress: SendInProgress,
    DeliveryCooldown: SendCooldown,
    DeliveryRateLimited: SendRateLimited,
    DeliveryUncertain: DeliveryFailed,
}


class QueueWorkflow:
    """The application module for capture, organisation, and delivery workflows."""

    def __init__(
        self,
        *,
        repository: QueueRepository,
        article_queue: ArticleQueue,
        sender: QueueSender,
        queue_lock: Lock,
        send_lock: Lock,
    ) -> None:
        self._repository = repository
        self._article_queue = article_queue
        self._sender = sender
        self._queue_lock = queue_lock
        self._send_lock = send_lock

    def capture(self, *, document: str, page: str, stage_for_delivery: bool = False):
        article = self._article_queue.add(document=document, url=page)
        if stage_for_delivery:
            with self._queue_lock:
                self._repository.ungroup_articles([article.identifier], to_send=True)
        return article

    def queue_article_for_delivery(self, identifier: str) -> None:
        with self._queue_lock:
            try:
                self._repository.ungroup_articles([identifier], to_send=True)
            except ValueError as exc:
                raise ArticleNotPending(str(exc)) from exc

    def start_individual_deliveries(self) -> QueueSendResult:
        try:
            return self._sender.start_individual_sends()
        except QueueSendError as exc:
            self._raise_send_error(exc)

    def send_draft_bundle(self, bundle_id: str) -> QueueSendResult:
        try:
            return self._sender.send(draft_bundle_id=bundle_id)
        except QueueSendError as exc:
            self._raise_send_error(exc)

    def send_next(self) -> None:
        """Advance the persistent individual-delivery queue once."""
        self._sender.send_next()

    def create_draft_bundle(self, *, title: str | None, article_ids: list[str]):
        with self._queue_lock:
            try:
                return self._repository.create_draft_bundle(
                    title=(title or "").strip() or None,
                    article_ids=article_ids,
                )
            except ValueError as exc:
                raise ArticleNotPending(str(exc)) from exc

    def delete_article(self, identifier: str) -> None:
        with self._queue_lock:
            try:
                deleted = self._repository.delete_pending_article(
                    identifier, lambda: self._article_queue.stage_deletion(identifier),
                )
            except ValueError as exc:
                raise ArticleNotPending(str(exc)) from exc
            except OSError as exc:
                raise ContentUnavailable("Could not remove article content") from exc
        if not deleted:
            raise ArticleNotFound(f"Article not found: {identifier}")

    def delete_empty_draft_bundles(self) -> list[str]:
        with self._queue_lock:
            return self._repository.delete_empty_draft_bundles()

    def rename_draft_bundle(self, *, bundle_id: str, title: str | None):
        with self._queue_lock:
            bundle = self._repository.update_draft_bundle_title(
                bundle_id,
                (title or "").strip() or None,
            )
        if bundle is None:
            raise DraftBundleNotFound(f"Draft bundle not found: {bundle_id}")
        return bundle

    def delete_draft_bundle(self, bundle_id: str) -> None:
        with self._queue_lock:
            try:
                deleted = self._repository.delete_draft_bundle(bundle_id)
            except ValueError as exc:
                raise SendInProgress(str(exc)) from exc
        if not deleted:
            raise DraftBundleNotFound(f"Draft bundle not found: {bundle_id}")

    def move_articles(
        self,
        *,
        article_ids: list[str],
        destination: str | None,
        bundle_id: str | None,
        position: int | None,
    ):
        if destination == "bundle" and not bundle_id:
            raise InvalidDestination("A bundle ID is required")
        if destination in {"inbox", "to_send"} and bundle_id:
            raise InvalidDestination("Inbox and To send cannot have a bundle ID")
        with self._queue_lock:
            try:
                if bundle_id:
                    bundle = self._repository.move_articles_to_bundle(
                        article_ids, bundle_id, position=position,
                    )
                else:
                    self._repository.ungroup_articles(
                        article_ids, to_send=destination == "to_send",
                    )
                    return None
            except ValueError as exc:
                raise ArticleNotPending(str(exc)) from exc
        if bundle is None:
            raise DraftBundleNotFound(f"Draft bundle not found: {bundle_id}")
        return bundle

    def reorder_draft_bundle(self, *, bundle_id: str, article_ids: list[str]):
        with self._queue_lock:
            try:
                bundle = self._repository.update_bundle_order(bundle_id, article_ids)
            except ValueError as exc:
                raise StaleOrdering(str(exc)) from exc
        if bundle is None:
            raise DraftBundleNotFound(f"Draft bundle not found: {bundle_id}")
        return bundle

    @property
    def sending(self) -> bool:
        return self._send_lock.locked()

    @property
    def pending_individual_deliveries(self) -> int:
        return self._sender.pending_individual_sends

    @staticmethod
    def _raise_send_error(error: QueueSendError) -> None:
        error_type = _DELIVERY_ERRORS.get(type(error), DeliveryFailed)
        raise error_type(str(error)) from error
