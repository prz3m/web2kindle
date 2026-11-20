"""Transport-neutral errors and values shared by application workflows."""

from __future__ import annotations


class WorkflowError(Exception):
    pass

class InvalidSendTarget(WorkflowError):
    pass


class InvalidDestination(WorkflowError):
    pass


class ArticleNotPending(WorkflowError):
    pass


class ArticleNotFound(WorkflowError):
    pass


class DraftBundleNotFound(WorkflowError):
    pass


class SendInProgress(WorkflowError):
    pass


class SendCooldown(WorkflowError):
    pass


class SendRateLimited(WorkflowError):
    pass


class ContentUnavailable(WorkflowError):
    pass


class DeliveryFailed(WorkflowError):
    pass


class StaleOrdering(WorkflowError):
    pass


class QueueSendError(Exception):
    pass


class DeliveryTargetInvalid(QueueSendError):
    pass


class DeliveryBundleMissing(QueueSendError):
    pass


class DeliveryArticleNotPending(QueueSendError):
    pass


class DeliveryInProgress(QueueSendError):
    pass


class DeliveryCooldown(QueueSendError):
    pass


class DeliveryRateLimited(QueueSendError):
    pass


class DeliveryContentMissing(QueueSendError):
    pass


class DeliveryUncertain(QueueSendError):
    pass


class DeliveryAuthorizationRequired(QueueSendError):
    pass
