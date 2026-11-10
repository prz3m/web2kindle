from __future__ import annotations

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class DraftBundleRecord(Base):
    __tablename__ = "draft_bundles"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[str] = mapped_column(Text, nullable=False)

    articles: Mapped[list[ArticleRecord]] = relationship(
        back_populates="draft_bundle",
        order_by="ArticleRecord.reading_position, ArticleRecord.captured_at, ArticleRecord.id",
    )


class SentBundleRecord(Base):
    __tablename__ = "sent_bundles"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    sent_at: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str | None] = mapped_column(Text, nullable=True)

    articles: Mapped[list[ArticleRecord]] = relationship(
        back_populates="sent_bundle",
        order_by="ArticleRecord.reading_position, ArticleRecord.captured_at, ArticleRecord.id",
    )


class ArticleRecord(Base):
    __tablename__ = "articles"
    __table_args__ = (
        CheckConstraint("draft_bundle_id IS NULL OR sent_bundle_id IS NULL"),
    )

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(Text, nullable=False)
    source_url: Mapped[str] = mapped_column(Text, nullable=False)
    source_host: Mapped[str | None] = mapped_column(Text, nullable=True)
    captured_at: Mapped[str] = mapped_column(Text, nullable=False)
    sent_bundle_id: Mapped[str | None] = mapped_column(
        Text,
        ForeignKey("sent_bundles.id", ondelete="RESTRICT", name="fk_articles_sent_bundle_id"),
        nullable=True,
    )
    draft_bundle_id: Mapped[str | None] = mapped_column(
        Text,
        ForeignKey("draft_bundles.id", ondelete="RESTRICT", name="fk_articles_draft_bundle_id"),
        nullable=True,
    )
    reading_position: Mapped[int | None] = mapped_column(Integer, nullable=True)

    sent_bundle: Mapped[SentBundleRecord | None] = relationship(
        back_populates="articles",
    )
    draft_bundle: Mapped[DraftBundleRecord | None] = relationship(
        back_populates="articles",
    )


class DeliveryJobRecord(Base):
    """The full lifecycle of one individually delivered article."""

    __tablename__ = "delivery_jobs"
    __table_args__ = (
        CheckConstraint("status IN ('staged', 'ready', 'sending', 'failed')"),
    )
    article_id: Mapped[str] = mapped_column(
        Text, ForeignKey("articles.id", ondelete="CASCADE"), primary_key=True,
    )
    requested_at: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="staged")
    error: Mapped[str | None] = mapped_column(Text, nullable=True)


class SendStateRecord(Base):
    """One shared cooldown for individual articles and manual bundle sends."""

    __tablename__ = "send_state"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    next_send_at: Mapped[str | None] = mapped_column(Text)
    rate_limit_attempts: Mapped[int] = mapped_column(Integer, default=0)


Index(
    "articles_ungrouped_order",
    ArticleRecord.captured_at,
    ArticleRecord.id,
    sqlite_where=(ArticleRecord.sent_bundle_id.is_(None)) & (ArticleRecord.draft_bundle_id.is_(None)),
)
Index(
    "articles_draft_bundle_order",
    ArticleRecord.draft_bundle_id,
    ArticleRecord.reading_position,
    ArticleRecord.captured_at,
    ArticleRecord.id,
    sqlite_where=ArticleRecord.draft_bundle_id.isnot(None),
)
Index(
    "articles_by_bundle",
    ArticleRecord.sent_bundle_id,
    ArticleRecord.source_host,
    ArticleRecord.captured_at,
    ArticleRecord.id,
)
Index(
    "sent_bundles_newest",
    SentBundleRecord.sent_at.desc(),
    SentBundleRecord.id.desc(),
)
Index(
    "draft_bundles_created",
    DraftBundleRecord.created_at,
    DraftBundleRecord.id,
)
