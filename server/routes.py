from __future__ import annotations

import logging
from contextlib import contextmanager

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse

from web2kindle.queue_repository import ArticleDTO, DraftBundleDTO

from .schemas import (
    ArticleSummary,
    BundleOrderRequestModel,
    CreateDraftBundleRequestModel,
    DeleteEmptyDraftBundlesResult,
    DraftBundleSummary,
    HistoryResponse,
    MoveArticlesRequestModel,
    Problem,
    QueueResponse,
    RenameDraftBundleRequestModel,
    SendArticlePostRequestModel,
    SendRequestModel,
    SendResult,
    SendStatusResponse,
    SentBundle,
)
from .sending import QueueSendError

logger = logging.getLogger("web2kindle.server.api")
router = APIRouter()

_SEND_ERROR_STATUS = {
    "invalid_send_target": 400,
    "draft_bundle_missing": 404,
    "article_content_missing": 409,
    "article_not_pending": 409,
    "send_in_progress": 409,
    "send_cooldown": 409,
    "send_rate_limited": 429,
    "send_failed": 502,
}


def queue_mutation(request: Request):
    """Serialize queue edits with delivery snapshots, without waiting for email delivery."""
    with request.app.state.queue_lock:
        yield


def enqueue_article(request: Request, identifier: str) -> None:
    with contextmanager(queue_mutation)(request):
        request.app.state.repository.ungroup_articles([identifier], to_send=True)


def _problem(status_code: int, code: str, detail: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content={"code": code, "detail": detail})


def _article_summary(article: ArticleDTO) -> ArticleSummary:
    return ArticleSummary.model_validate(article)


def _draft_bundle_summary(bundle: DraftBundleDTO) -> DraftBundleSummary:
    return DraftBundleSummary(
        bundle_id=bundle.bundle_id,
        title=bundle.title,
        created_at=bundle.created_at,
        article_count=bundle.article_count,
        articles=[_article_summary(article) for article in bundle.articles],
    )


@router.get("/health")
def health_get():
    return {"status": "ok"}


@router.post("/queue")
def queue_article_post(
    request_body: SendArticlePostRequestModel,
    request: Request,
    page: str,
):
    logger.info("Adding article to queue: page=%s", page)
    article = request.app.state.article_queue.add(document=request_body.document, url=page)
    return {
        "status": "queued",
        "identifier": article.identifier,
        "title": article.title,
    }


@router.post("/send-now", dependencies=[Depends(queue_mutation)])
def send_article_now_post(
    request_body: SendArticlePostRequestModel,
    page: str,
    request: Request,
):
    article = request.app.state.article_queue.add(document=request_body.document, url=page)
    request.app.state.repository.ungroup_articles([article.identifier], to_send=True)
    return {"status": "queued", "identifier": article.identifier, "title": article.title}


@router.get("/api/queue", response_model=QueueResponse)
def queue_get(request: Request):
    response = request.app.state.repository.pending_articles()
    return QueueResponse(
        article_count=response.article_count,
        draft_bundles=[_draft_bundle_summary(bundle) for bundle in response.draft_bundles],
        to_send_articles=[_article_summary(article) for article in response.to_send_articles],
        delivery_articles=[_article_summary(article) for article in response.delivery_articles],
        ungrouped_articles=[
            _article_summary(article) for article in response.ungrouped_articles
        ],
    )


@router.get("/api/history", response_model=HistoryResponse)
def history_get(request: Request):
    bundles = request.app.state.repository.history()
    return HistoryResponse(
        bundles=[
            SentBundle(
                bundle_id=bundle.bundle_id,
                sent_at=bundle.sent_at,
                title=bundle.title,
                article_count=bundle.article_count,
                articles=[_article_summary(article) for article in bundle.articles],
            )
            for bundle in bundles
        ]
    )


@router.get("/api/send-status", response_model=SendStatusResponse)
def send_status_get(request: Request):
    return SendStatusResponse(
        status="sending" if request.app.state.send_lock.locked() else "idle",
        next_send_at=request.app.state.repository.next_send_at(),
        pending_individual_sends=request.app.state.sender.pending_individual_sends,
    )


@router.post("/api/send-individuals", response_model=SendResult)
def send_individuals_post(request: Request):
    try:
        result = request.app.state.sender.start_individual_sends()
    except QueueSendError as exc:
        return _problem(_SEND_ERROR_STATUS[exc.code], exc.code, exc.detail)
    return SendResult(
        status=result.status, article_count=result.article_count,
        bundle_id=None, sent_at=None,
    )


@router.post(
    "/api/send",
    response_model=SendResult,
    responses={
        400: {"model": Problem},
        404: {"model": Problem},
        409: {"model": Problem},
        502: {"model": Problem},
    },
)
def send_api_post(request_body: SendRequestModel, request: Request):
    if (request_body.article_id is None) == (request_body.draft_bundle_id is None):
        return _problem(400, "invalid_send_target", "Provide exactly one of article_id or draft_bundle_id")
    if request_body.article_id is not None:
        try:
            enqueue_article(request, request_body.article_id)
        except ValueError as exc:
            return _problem(409, "article_not_pending", str(exc))
        return SendResult(status="queued", article_count=1, bundle_id=None, sent_at=None)
    sender = request.app.state.sender
    try:
        result = sender.send(
            article_id=request_body.article_id,
            draft_bundle_id=request_body.draft_bundle_id,
        )
    except QueueSendError as exc:
        return _problem(_SEND_ERROR_STATUS[exc.code], exc.code, exc.detail)
    return SendResult(
        status=result.status,
        article_count=result.article_count,
        bundle_id=result.bundle_id,
        sent_at=result.sent_at,
        title=result.title,
    )


@router.post(
    "/api/draft-bundles",
    dependencies=[Depends(queue_mutation)],
    response_model=DraftBundleSummary,
    responses={400: {"model": Problem}, 409: {"model": Problem}},
)
def draft_bundle_post(request_body: CreateDraftBundleRequestModel, request: Request):
    try:
        bundle = request.app.state.repository.create_draft_bundle(
            title=(request_body.title or "").strip() or None,
            article_ids=request_body.article_ids,
        )
    except ValueError as exc:
        return _problem(409, "article_not_pending", str(exc))
    return _draft_bundle_summary(bundle)


@router.delete(
    "/api/draft-bundles/empty",
    dependencies=[Depends(queue_mutation)],
    response_model=DeleteEmptyDraftBundlesResult,
)
def empty_draft_bundles_delete(request: Request):
    return DeleteEmptyDraftBundlesResult(
        deleted_bundle_ids=request.app.state.repository.delete_empty_draft_bundles()
    )


@router.patch(
    "/api/draft-bundles/{bundle_id}",
    dependencies=[Depends(queue_mutation)],
    response_model=DraftBundleSummary,
    responses={404: {"model": Problem}},
)
def draft_bundle_patch(
    bundle_id: str,
    request_body: RenameDraftBundleRequestModel,
    request: Request,
):
    bundle = request.app.state.repository.update_draft_bundle_title(
        bundle_id,
        (request_body.title or "").strip() or None,
    )
    if bundle is None:
        return _problem(404, "draft_bundle_missing", f"Draft bundle not found: {bundle_id}")
    return _draft_bundle_summary(bundle)


@router.delete("/api/draft-bundles/{bundle_id}", dependencies=[Depends(queue_mutation)], responses={404: {"model": Problem}})
def draft_bundle_delete(bundle_id: str, request: Request):
    try:
        deleted = request.app.state.repository.delete_draft_bundle(bundle_id)
    except ValueError as exc:
        return _problem(409, "send_in_progress", str(exc))
    if not deleted:
        return _problem(404, "draft_bundle_missing", f"Draft bundle not found: {bundle_id}")
    return {"status": "deleted"}


@router.patch(
    "/api/articles/grouping",
    dependencies=[Depends(queue_mutation)],
    responses={404: {"model": Problem}, 409: {"model": Problem}},
)
def articles_grouping_patch(request_body: MoveArticlesRequestModel, request: Request):
    if request_body.destination == "bundle" and not request_body.draft_bundle_id:
        return _problem(400, "invalid_destination", "A bundle ID is required")
    if request_body.destination in {"inbox", "to_send"} and request_body.draft_bundle_id:
        return _problem(400, "invalid_destination", "Inbox and To send cannot have a bundle ID")
    if request_body.draft_bundle_id:
        try:
            bundle = request.app.state.repository.move_articles_to_bundle(
                request_body.article_ids,
                request_body.draft_bundle_id,
                position=request_body.position,
            )
        except ValueError as exc:
            return _problem(409, "article_not_pending", str(exc))
        if bundle is None:
            return _problem(
                404,
                "draft_bundle_missing",
                f"Draft bundle not found: {request_body.draft_bundle_id}",
            )
        return _draft_bundle_summary(bundle)

    try:
        request.app.state.repository.ungroup_articles(
            request_body.article_ids, to_send=request_body.destination == "to_send",
        )
    except ValueError as exc:
        return _problem(409, "article_not_pending", str(exc))
    return {"status": "ungrouped"}


@router.put(
    "/api/draft-bundles/{bundle_id}/order",
    dependencies=[Depends(queue_mutation)],
    response_model=DraftBundleSummary,
    responses={404: {"model": Problem}, 409: {"model": Problem}},
)
def draft_bundle_order_put(
    bundle_id: str,
    request_body: BundleOrderRequestModel,
    request: Request,
):
    try:
        bundle = request.app.state.repository.update_bundle_order(
            bundle_id,
            request_body.article_ids,
        )
    except ValueError as exc:
        return _problem(409, "stale_ordering", str(exc))
    if bundle is None:
        return _problem(404, "draft_bundle_missing", f"Draft bundle not found: {bundle_id}")
    return _draft_bundle_summary(bundle)
