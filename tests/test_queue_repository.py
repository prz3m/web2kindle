from __future__ import annotations

from pathlib import Path

from conftest import write_article
from web2kindle.queue_repository import ArticleDTO


def test_database_records_survive_without_files_and_orphans_are_ignored(
    repository,
    queue_root: Path,
) -> None:
    repository.upsert_pending(
        ArticleDTO(
            identifier="db-pending",
            title="Database Pending",
            language="en",
            source_url="https://example.com/pending",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    sent = ArticleDTO(
        identifier="db-sent",
        title="Database Sent",
        language="en",
        source_url="https://example.com/sent",
        source_host="example.com",
        captured_at="2026-09-01T08:30:00Z",
    )
    repository.finalize_sent(
        bundle_id="20260901T090000000000Z",
        sent_at="2026-09-01T09:00:00Z",
        articles=[sent],
    )
    write_article(
        queue_root / "pending" / "orphan-pending",
        identifier="orphan-pending",
    )
    write_article(
        queue_root / "sent" / "orphan-bundle" / "orphan-sent",
        identifier="orphan-sent",
    )

    pending_response = repository.pending_articles()
    assert [article.identifier for article in pending_response.ungrouped_articles] == ["db-pending"]
    history = repository.history()
    assert history[0].bundle_id == "20260901T090000000000Z"
    assert [article.identifier for article in history[0].articles] == ["db-sent"]


def test_pending_and_history_ordering(repository) -> None:
    repository.upsert_pending(
        ArticleDTO(
            "b",
            "B",
            "en",
            "https://b.example/post",
            "b.example",
            "2026-09-01T08:31:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            "a",
            "A",
            "en",
            "https://a.example/post",
            "a.example",
            "2026-09-01T08:30:00+00:00",
        )
    )
    pending_response = repository.pending_articles()
    repository.finalize_sent(
        bundle_id="20260901T100000000000Z",
        sent_at="2026-09-01T10:00:00Z",
        articles=[pending_response.ungrouped_articles[-1]],
    )

    pending_response = repository.pending_articles()
    assert [article.identifier for article in pending_response.ungrouped_articles] == ["b"]
    assert pending_response.ungrouped_articles[0].captured_at == "2026-09-01T08:31:00Z"
    assert repository.history()[0].bundle_id == "20260901T100000000000Z"


def test_draft_bundle_crud(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-2",
            title="Article 2",
            language="en",
            source_url="https://example.com/2",
            source_host="example.com",
            captured_at="2026-09-01T08:01:00Z",
        )
    )
    
    # Create a draft bundle
    bundle = repository.create_draft_bundle(
        title="My Bundle",
        article_ids=["article-1", "article-2"]
    )
    
    assert bundle.title == "My Bundle"
    assert bundle.article_count == 2
    assert [article.identifier for article in bundle.articles] == ["article-1", "article-2"]
    
    # Get the draft bundle
    retrieved_bundle = repository.get_draft_bundle(bundle.bundle_id)
    assert retrieved_bundle is not None
    assert retrieved_bundle.title == "My Bundle"
    assert retrieved_bundle.article_count == 2
    assert [article.identifier for article in retrieved_bundle.articles] == ["article-1", "article-2"]
    
    # Update the draft bundle title
    updated_bundle = repository.update_draft_bundle_title(bundle.bundle_id, "Updated Title")
    assert updated_bundle is not None
    assert updated_bundle.title == "Updated Title"
    
    # Delete the draft bundle
    success = repository.delete_draft_bundle(bundle.bundle_id)
    assert success
    
    # Verify bundle is deleted
    deleted_bundle = repository.get_draft_bundle(bundle.bundle_id)
    assert deleted_bundle is None
    
    # Verify articles are ungrouped
    pending_response = repository.pending_articles()
    assert [article.identifier for article in pending_response.ungrouped_articles] == ["article-2", "article-1"]


def test_empty_draft_bundle_is_persisted(repository) -> None:
    bundle = repository.create_draft_bundle(title="Reading", article_ids=[])

    retrieved = repository.get_draft_bundle(bundle.bundle_id)
    assert retrieved is not None
    assert retrieved.title == "Reading"
    assert retrieved.article_count == 0


def test_delete_empty_draft_bundles_only_deletes_currently_empty_bundles(repository) -> None:
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    empty = repository.create_draft_bundle(title="Empty", article_ids=[])
    no_longer_empty = repository.create_draft_bundle(title="Filled later", article_ids=[])
    repository.move_articles_to_bundle(["article-1"], no_longer_empty.bundle_id)

    deleted_ids = repository.delete_empty_draft_bundles()

    assert deleted_ids == [empty.bundle_id]
    assert repository.get_draft_bundle(empty.bundle_id) is None
    retained = repository.get_draft_bundle(no_longer_empty.bundle_id)
    assert retained is not None
    assert [article.identifier for article in retained.articles] == ["article-1"]
    assert repository.delete_empty_draft_bundles() == []


def test_draft_bundle_exclusive_membership(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-2",
            title="Article 2",
            language="en",
            source_url="https://example.com/2",
            source_host="example.com",
            captured_at="2026-09-01T08:01:00Z",
        )
    )
    
    # Create first bundle
    bundle1 = repository.create_draft_bundle(
        title="Bundle 1",
        article_ids=["article-1"]
    )
    
    # Create second bundle with the same article
    bundle2 = repository.create_draft_bundle(
        title="Bundle 2",
        article_ids=["article-1", "article-2"]
    )
    
    # Verify article is in second bundle and not in first
    bundle1_updated = repository.get_draft_bundle(bundle1.bundle_id)
    assert bundle1_updated is not None
    assert bundle1_updated.article_count == 0
    
    bundle2_updated = repository.get_draft_bundle(bundle2.bundle_id)
    assert bundle2_updated is not None
    assert bundle2_updated.article_count == 2
    assert [article.identifier for article in bundle2_updated.articles] == ["article-1", "article-2"]


def test_draft_bundle_moves_and_ungrouping(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-2",
            title="Article 2",
            language="en",
            source_url="https://example.com/2",
            source_host="example.com",
            captured_at="2026-09-01T08:01:00Z",
        )
    )
    
    # Create a bundle
    bundle = repository.create_draft_bundle(
        title="My Bundle",
        article_ids=["article-1", "article-2"]
    )
    
    # Move article to a new bundle
    bundle2 = repository.create_draft_bundle(
        title="Bundle 2",
        article_ids=["article-1"]
    )
    
    # Verify article moved
    updated_bundle1 = repository.get_draft_bundle(bundle.bundle_id)
    assert updated_bundle1 is not None
    assert updated_bundle1.article_count == 1
    assert updated_bundle1.articles[0].identifier == "article-2"
    
    updated_bundle2 = repository.get_draft_bundle(bundle2.bundle_id)
    assert updated_bundle2 is not None
    assert updated_bundle2.article_count == 1
    assert updated_bundle2.articles[0].identifier == "article-1"
    
    # Ungroup articles
    repository.ungroup_articles(["article-1"])

    # Empty bundles remain available as reusable destinations.
    updated_bundle2 = repository.get_draft_bundle(bundle2.bundle_id)
    assert updated_bundle2 is not None
    assert updated_bundle2.article_count == 0

    # article-1 is ungrouped; article-2 remains in bundle1
    pending_response = repository.pending_articles()
    assert [a.identifier for a in pending_response.ungrouped_articles] == ["article-1"]
    assert len(pending_response.draft_bundles) == 2
    populated_bundle = next(
        candidate for candidate in pending_response.draft_bundles if candidate.bundle_id == bundle.bundle_id
    )
    assert [a.identifier for a in populated_bundle.articles] == ["article-2"]


def test_draft_bundle_order_persistence_and_compaction(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-2",
            title="Article 2",
            language="en",
            source_url="https://example.com/2",
            source_host="example.com",
            captured_at="2026-09-01T08:01:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-3",
            title="Article 3",
            language="en",
            source_url="https://example.com/3",
            source_host="example.com",
            captured_at="2026-09-01T08:02:00Z",
        )
    )
    
    # Create a bundle
    bundle = repository.create_draft_bundle(
        title="My Bundle",
        article_ids=["article-1", "article-2", "article-3"]
    )
    
    # Verify initial order
    assert [article.identifier for article in bundle.articles] == ["article-1", "article-2", "article-3"]
    
    # Update order
    updated_bundle = repository.update_bundle_order(
        bundle.bundle_id,
        ["article-3", "article-1", "article-2"]
    )
    
    assert updated_bundle is not None
    assert [article.identifier for article in updated_bundle.articles] == ["article-3", "article-1", "article-2"]
    
    # Move article out to test position compaction
    bundle2 = repository.create_draft_bundle(
        title="Bundle 2",
        article_ids=["article-1"]
    )
    
    # Verify positions are compacted
    updated_bundle = repository.get_draft_bundle(bundle.bundle_id)
    assert updated_bundle is not None
    assert [article.identifier for article in updated_bundle.articles] == ["article-3", "article-2"]


def test_draft_bundle_stale_order_rejection(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-2",
            title="Article 2",
            language="en",
            source_url="https://example.com/2",
            source_host="example.com",
            captured_at="2026-09-01T08:01:00Z",
        )
    )
    
    # Create a bundle
    bundle = repository.create_draft_bundle(
        title="My Bundle",
        article_ids=["article-1", "article-2"]
    )
    
    # Try to update with stale order (missing article-2)
    try:
        repository.update_bundle_order(
            bundle.bundle_id,
            ["article-1"]
        )
        assert False, "Expected ValueError for stale order"
    except ValueError as e:
        assert "Stale ordering" in str(e)


def test_draft_bundle_remains_after_its_last_article_is_ungrouped(repository) -> None:
    # Add some articles
    repository.upsert_pending(
        ArticleDTO(
            identifier="article-1",
            title="Article 1",
            language="en",
            source_url="https://example.com/1",
            source_host="example.com",
            captured_at="2026-09-01T08:00:00Z",
        )
    )
    
    # Create a bundle
    bundle = repository.create_draft_bundle(
        title="My Bundle",
        article_ids=["article-1"]
    )
    
    # Verify bundle exists
    retrieved_bundle = repository.get_draft_bundle(bundle.bundle_id)
    assert retrieved_bundle is not None
    
    # Ungrouping the article leaves the empty bundle available.
    repository.ungroup_articles(["article-1"])

    empty_bundle = repository.get_draft_bundle(bundle.bundle_id)
    assert empty_bundle is not None
    assert empty_bundle.article_count == 0


def test_move_articles_inserts_at_requested_position(repository) -> None:
    for identifier in ("a", "b", "c", "d"):
        repository.upsert_pending(
            ArticleDTO(
                identifier=identifier,
                title=identifier.upper(),
                language="en",
                source_url=f"https://example.com/{identifier}",
                source_host="example.com",
                captured_at="2026-09-01T08:00:00Z",
            )
        )
    source = repository.create_draft_bundle(title="Source", article_ids=["a", "b"])
    target = repository.create_draft_bundle(title="Target", article_ids=["c", "d"])

    moved = repository.move_articles_to_bundle(["b"], target.bundle_id, position=1)

    assert moved is not None
    assert [article.identifier for article in moved.articles] == ["c", "b", "d"]
    remaining = repository.get_draft_bundle(source.bundle_id)
    assert remaining is not None
    assert [article.identifier for article in remaining.articles] == ["a"]


def test_sending_bundle_members_removes_them_from_draft_bundle(repository) -> None:
    for identifier in ("a", "b"):
        repository.upsert_pending(
            ArticleDTO(
                identifier=identifier,
                title=identifier.upper(),
                language="en",
                source_url=f"https://example.com/{identifier}",
                source_host="example.com",
                captured_at="2026-09-01T08:00:00Z",
            )
        )
    bundle = repository.create_draft_bundle(title="Trip", article_ids=["a", "b"])

    repository.finalize_sent(
        bundle_id="20260901T090000000000Z",
        sent_at="2026-09-01T09:00:00Z",
        articles=list(bundle.articles),
        title="Trip",
    )

    response = repository.pending_articles()
    assert response.article_count == 0
    assert len(response.draft_bundles) == 1
    assert response.draft_bundles[0].bundle_id == bundle.bundle_id
    assert response.draft_bundles[0].articles == []
    assert response.ungrouped_articles == []
    history = repository.history()
    assert history[0].title == "Trip"
    assert [a.identifier for a in history[0].articles] == ["a", "b"]


def test_sending_partial_bundle_keeps_remaining_members(repository) -> None:
    for identifier in ("a", "b"):
        repository.upsert_pending(
            ArticleDTO(
                identifier=identifier,
                title=identifier.upper(),
                language="en",
                source_url=f"https://example.com/{identifier}",
                source_host="example.com",
                captured_at="2026-09-01T08:00:00Z",
            )
        )
    bundle = repository.create_draft_bundle(title="Trip", article_ids=["a", "b"])

    repository.finalize_sent(
        bundle_id="20260901T090000000000Z",
        sent_at="2026-09-01T09:00:00Z",
        articles=[bundle.articles[0]],
        title="A",
    )

    response = repository.pending_articles()
    assert response.article_count == 1
    assert len(response.draft_bundles) == 1
    assert [a.identifier for a in response.draft_bundles[0].articles] == ["b"]
    assert response.draft_bundles[0].articles[0].captured_at == "2026-09-01T08:00:00Z"
