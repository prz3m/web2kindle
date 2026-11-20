from __future__ import annotations

import logging

from typing import Annotated

from fastapi import APIRouter, Depends, Request

from .queue_repository import QueueRepository

from .workflow_errors import InvalidSendTarget
from .service.queue import QueueWorkflow
from .schemas import (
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
    UngroupedResult,
)
logger = logging.getLogger("web2kindle.server.api")
router = APIRouter()

def get_queue_repository(request: Request) -> QueueRepository:
    return request.app.state.repository


def get_queue_workflow(request: Request) -> QueueWorkflow:
    return request.app.state.workflow


QueueWorkflowDependency = Annotated[QueueWorkflow, Depends(get_queue_workflow)]
QueueRepositoryDependency = Annotated[QueueRepository, Depends(get_queue_repository)]


@router.get("/health")
def health_get():
    return {"status": "ok"}


@router.post("/queue")
def queue_article_post(
    request_body: SendArticlePostRequestModel,
    service: QueueWorkflowDependency,
    page: str,
):
    logger.info("Adding article to queue: page=%s", page)
    article = service.capture(
        document=request_body.document, page=page,
    )
    return {
        "status": "queued",
        "identifier": article.identifier,
        "title": article.title,
    }


@router.get("/api/queue", response_model=QueueResponse)
def queue_get(repository: QueueRepositoryDependency):
    return repository.pending_articles()


@router.get("/api/history", response_model=HistoryResponse)
def history_get(repository: QueueRepositoryDependency):
    return {"bundles": repository.history()}


@router.get("/api/send-status", response_model=SendStatusResponse)
def send_status_get(
    service: QueueWorkflowDependency,
    repository: QueueRepositoryDependency,
):
    return {
        "status": "sending" if service.sending else "idle",
        "next_send_at": repository.next_send_at(),
        "pending_individual_sends": service.pending_individual_deliveries,
    }


@router.post("/api/send-individuals", response_model=SendResult)
def send_individuals_post(service: QueueWorkflowDependency):
    return service.start_individual_deliveries()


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
def send_api_post(request_body: SendRequestModel, service: QueueWorkflowDependency):
    if (request_body.article_id is None) == (request_body.draft_bundle_id is None):
        raise InvalidSendTarget("Provide exactly one of article_id or draft_bundle_id")
    if request_body.article_id is not None:
        service.queue_article_for_delivery(request_body.article_id)
        return {"status": "queued", "article_count": 1, "bundle_id": None, "sent_at": None}
    return service.send_draft_bundle(request_body.draft_bundle_id)


@router.post(
    "/api/draft-bundles",
    response_model=DraftBundleSummary,
    responses={400: {"model": Problem}, 409: {"model": Problem}},
)
def draft_bundle_post(
    request_body: CreateDraftBundleRequestModel,
    service: QueueWorkflowDependency,
):
    bundle = service.create_draft_bundle(
        title=request_body.title, article_ids=request_body.article_ids,
    )
    return bundle


@router.delete(
    "/api/draft-bundles/empty",
    response_model=DeleteEmptyDraftBundlesResult,
)
def empty_draft_bundles_delete(service: QueueWorkflowDependency):
    return {"deleted_bundle_ids": service.delete_empty_draft_bundles()}


@router.patch(
    "/api/draft-bundles/{bundle_id}",
    response_model=DraftBundleSummary,
    responses={404: {"model": Problem}},
)
def draft_bundle_patch(
    bundle_id: str,
    request_body: RenameDraftBundleRequestModel,
    service: QueueWorkflowDependency,
):
    bundle = service.rename_draft_bundle(
        bundle_id=bundle_id, title=request_body.title,
    )
    return bundle


@router.delete("/api/draft-bundles/{bundle_id}", responses={404: {"model": Problem}})
def draft_bundle_delete(bundle_id: str, service: QueueWorkflowDependency):
    service.delete_draft_bundle(bundle_id)
    return {"status": "deleted"}


@router.delete("/api/articles/{identifier}", responses={404: {"model": Problem}, 409: {"model": Problem}})
def article_delete(identifier: str, service: QueueWorkflowDependency):
    service.delete_article(identifier)
    return {"status": "deleted"}


@router.patch(
    "/api/articles/grouping",
    response_model=DraftBundleSummary | UngroupedResult,
    responses={404: {"model": Problem}, 409: {"model": Problem}},
)
def articles_grouping_patch(
    request_body: MoveArticlesRequestModel,
    service: QueueWorkflowDependency,
):
    bundle = service.move_articles(
        article_ids=request_body.article_ids,
        destination=request_body.destination,
        bundle_id=request_body.draft_bundle_id,
        position=request_body.position,
    )
    if bundle is not None:
        return bundle
    return {"status": "ungrouped"}


@router.put(
    "/api/draft-bundles/{bundle_id}/order",
    response_model=DraftBundleSummary,
    responses={404: {"model": Problem}, 409: {"model": Problem}},
)
def draft_bundle_order_put(
    bundle_id: str,
    request_body: BundleOrderRequestModel,
    service: QueueWorkflowDependency,
):
    bundle = service.reorder_draft_bundle(
        bundle_id=bundle_id, article_ids=request_body.article_ids,
    )
    return bundle
