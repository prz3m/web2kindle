"""create queue history tables

Revision ID: 0001_queue_history
Revises:
Create Date: 2026-09-01
"""

from __future__ import annotations

from typing import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001_queue_history"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "sent_bundles",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("sent_at", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "draft_bundles",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=True),
        sa.Column("created_at", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "articles",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("language", sa.Text(), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("source_host", sa.Text(), nullable=True),
        sa.Column("captured_at", sa.Text(), nullable=False),
        sa.Column("sent_bundle_id", sa.Text(), nullable=True),
        sa.Column("draft_bundle_id", sa.Text(), nullable=True),
        sa.Column("reading_position", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(
            ["sent_bundle_id"],
            ["sent_bundles.id"],
            ondelete="RESTRICT",
            name="fk_articles_sent_bundle_id",
        ),
        sa.ForeignKeyConstraint(
            ["draft_bundle_id"],
            ["draft_bundles.id"],
            ondelete="RESTRICT",
            name="fk_articles_draft_bundle_id",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "articles_ungrouped_order",
        "articles",
        ["captured_at", "id"],
        sqlite_where=sa.text("sent_bundle_id IS NULL AND draft_bundle_id IS NULL"),
    )
    op.create_index(
        "articles_draft_bundle_order",
        "articles",
        ["draft_bundle_id", "reading_position", "captured_at", "id"],
        sqlite_where=sa.text("draft_bundle_id IS NOT NULL"),
    )
    op.create_index(
        "articles_by_bundle",
        "articles",
        ["sent_bundle_id", "source_host", "captured_at", "id"],
    )
    op.create_index(
        "sent_bundles_newest",
        "sent_bundles",
        [sa.text("sent_at DESC"), sa.text("id DESC")],
    )
    op.create_index(
        "draft_bundles_created",
        "draft_bundles",
        ["created_at", "id"],
    )


def downgrade() -> None:
    op.drop_index("draft_bundles_created", table_name="draft_bundles")
    op.drop_index("sent_bundles_newest", table_name="sent_bundles")
    op.drop_index("articles_by_bundle", table_name="articles")
    op.drop_index("articles_draft_bundle_order", table_name="articles")
    op.drop_index("articles_ungrouped_order", table_name="articles")
    op.drop_table("articles")
    op.drop_table("draft_bundles")
    op.drop_table("sent_bundles")
