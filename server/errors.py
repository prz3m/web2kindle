"""FastAPI translation of transport-neutral workflow failures."""

from fastapi.responses import JSONResponse

from .workflow_errors import (
    ArticleNotPending,
    ArticleNotFound,
    ContentUnavailable,
    DeliveryFailed,
    DraftBundleNotFound,
    InvalidDestination,
    InvalidSendTarget,
    SendCooldown,
    SendInProgress,
    SendRateLimited,
    StaleOrdering,
    WorkflowError,
)

_HTTP_PROBLEMS: dict[type[WorkflowError], tuple[int, str]] = {
    InvalidSendTarget: (400, "invalid_send_target"),
    InvalidDestination: (400, "invalid_destination"),
    ArticleNotFound: (404, "article_missing"),
    DraftBundleNotFound: (404, "draft_bundle_missing"),
    ContentUnavailable: (409, "article_content_missing"),
    ArticleNotPending: (409, "article_not_pending"),
    SendInProgress: (409, "send_in_progress"),
    SendCooldown: (409, "send_cooldown"),
    StaleOrdering: (409, "stale_ordering"),
    SendRateLimited: (429, "send_rate_limited"),
    DeliveryFailed: (502, "send_failed"),
}


def workflow_error_response(error: WorkflowError) -> JSONResponse:
    """Return the stable HTTP problem response for a workflow failure."""
    status_code, code = _HTTP_PROBLEMS.get(type(error), (500, "workflow_error"))
    return JSONResponse(
        status_code=status_code,
        content={"code": code, "detail": str(error)},
    )
