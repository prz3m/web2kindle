from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field
from typing import Literal


class SendArticlePostRequestModel(BaseModel):
    document: str


class ArticleSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    identifier: str
    title: str
    language: str
    source_url: str
    source_host: str | None
    captured_at: str
    queued_for_send_at: str | None = None
    sending_at: str | None = None
    send_error: str | None = None


class DraftBundleSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    bundle_id: str
    title: str | None
    created_at: str
    article_count: int
    articles: list[ArticleSummary]


class QueueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    article_count: int
    draft_bundles: list[DraftBundleSummary]
    ungrouped_articles: list[ArticleSummary]
    to_send_articles: list[ArticleSummary]
    delivery_articles: list[ArticleSummary] = Field(default_factory=list)


class SentBundle(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    bundle_id: str
    sent_at: str
    title: str | None = None
    article_count: int
    articles: list[ArticleSummary]


class HistoryResponse(BaseModel):
    bundles: list[SentBundle]


class SendStatusResponse(BaseModel):
    status: str
    pending_individual_sends: int = 0
    next_send_at: str | None = None


class SendResult(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: str
    article_count: int
    bundle_id: str | None
    sent_at: str | None
    title: str | None = None


class Problem(BaseModel):
    code: str
    detail: str


class SendRequestModel(BaseModel):
    article_id: str | None = None
    draft_bundle_id: str | None = None


class CreateDraftBundleRequestModel(BaseModel):
    title: str | None = None
    article_ids: list[str]


class RenameDraftBundleRequestModel(BaseModel):
    title: str | None = None


class DeleteEmptyDraftBundlesResult(BaseModel):
    deleted_bundle_ids: list[str]


class UngroupedResult(BaseModel):
    status: Literal["ungrouped"]


class MoveArticlesRequestModel(BaseModel):
    article_ids: list[str]
    destination: Literal["inbox", "to_send", "bundle"] | None = None
    draft_bundle_id: str | None = None
    position: int | None = None


class BundleOrderRequestModel(BaseModel):
    article_ids: list[str]
