from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from conftest import write_article
from server.api import create_app as _create_app
from server.queue_repository import ArticleDTO


def create_app(**kwargs):
    return _create_app(start_sender=False, send_interval_seconds=0, **kwargs)


def test_lifespan_migrates_ignores_orphans_and_supports_legacy_routes(tmp_path: Path) -> None:
    write_article(
        tmp_path / "queue" / "pending" / "legacy",
        identifier="legacy",
        title="Legacy",
        source_url="https://news.example/story",
    )
    app = create_app(documents_dir=tmp_path, kindle_sender=lambda _path: "message", mount_static=False)

    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "ok"}
        assert client.get("/api/queue").json()["article_count"] == 0
        app.state.repository.upsert_pending(
            ArticleDTO(
                "legacy",
                "Legacy",
                "en",
                "https://news.example/story",
                "news.example",
                "2026-09-01T08:30:00Z",
            )
        )
        response = client.post("/api/send", json={"article_id": "legacy"})
        assert response.status_code == 200, response.text
        assert response.json()["status"] == "queued"
        assert client.post('/api/send-individuals').json()['status'] == 'started'
        app.state.sender.send_next()
        history = client.get("/api/history").json()["bundles"]
        assert history[0]["article_count"] == 1
        assert history[0]["title"] == "Legacy"
        # The compatibility route is removed.
        assert client.post("/send").status_code in (404, 405)
        assert not (tmp_path / "queue" / "web2kindle.simulated-sends.log").exists()

    assert app.state.engine.pool.status()


def test_send_failure_preserves_pending(tmp_path: Path) -> None:
    write_article(tmp_path / "queue" / "pending" / "a", identifier="a")

    def fail(_path: str) -> str:
        raise RuntimeError("gmail refused")

    app = create_app(documents_dir=tmp_path, kindle_sender=fail, mount_static=False)
    with TestClient(app) as client:
        app.state.repository.upsert_pending(
            ArticleDTO(
                "a",
                "Article",
                "en",
                "https://example.com/read",
                "example.com",
                "2026-09-01T08:30:00Z",
            )
        )
        response = client.post("/api/send", json={"article_id": "a"})
        assert response.status_code == 200
        assert response.json()["status"] == "queued"
        assert client.post('/api/send-individuals').json()['status'] == 'started'
        app.state.sender.send_next()
        assert "Check Gmail" in client.get("/api/queue").json()["delivery_articles"][0]["send_error"]
        assert client.get("/api/queue").json()["article_count"] == 1
        assert client.get("/api/history").json()["bundles"] == []


def test_delete_empty_draft_bundles_keeps_non_empty_bundles(tmp_path: Path) -> None:
    app = create_app(documents_dir=tmp_path, mount_static=False)
    with TestClient(app) as client:
        _seed(client, "a", "2026-09-01T08:00:00Z")
        empty_ids = {
            client.post("/api/draft-bundles", json={"title": title, "article_ids": []}).json()[
                "bundle_id"
            ]
            for title in ("Empty one", "Empty two")
        }
        non_empty_id = client.post(
            "/api/draft-bundles", json={"title": "Keep", "article_ids": ["a"]}
        ).json()["bundle_id"]

        response = client.delete("/api/draft-bundles/empty")

        assert response.status_code == 200
        assert set(response.json()["deleted_bundle_ids"]) == empty_ids
        queue = client.get("/api/queue").json()
        assert [bundle["bundle_id"] for bundle in queue["draft_bundles"]] == [non_empty_id]
        assert queue["draft_bundles"][0]["articles"][0]["identifier"] == "a"
        assert client.delete("/api/draft-bundles/empty").json() == {"deleted_bundle_ids": []}


def test_database_only_records_survive_application_restart(tmp_path: Path) -> None:
    first_app = create_app(documents_dir=tmp_path, mount_static=False)
    with TestClient(first_app):
        first_app.state.repository.upsert_pending(
            ArticleDTO(
                "pending",
                "Pending",
                "en",
                "https://example.com/pending",
                "example.com",
                "2026-09-01T08:30:00Z",
            )
        )
        first_app.state.repository.finalize_sent(
            bundle_id="20260901T090000000000Z",
            sent_at="2026-09-01T09:00:00Z",
            articles=[
                ArticleDTO(
                    "sent",
                    "Sent",
                    "en",
                    "https://example.com/sent",
                    "example.com",
                    "2026-09-01T08:00:00Z",
                )
            ],
        )

        second_app = create_app(documents_dir=tmp_path, mount_static=False)
    with TestClient(second_app) as client:
        assert client.get("/api/queue").json()["ungrouped_articles"][0]["identifier"] == "pending"
        history = client.get("/api/history").json()["bundles"]
        assert history[0]["articles"][0]["identifier"] == "sent"


def test_selected_database_file_does_not_change_content_root(tmp_path: Path) -> None:
    documents_dir = tmp_path / "documents"
    database_file = tmp_path / "databases" / "selected.sqlite3"
    app = create_app(
        documents_dir=documents_dir,
        database_file=database_file,
        mount_static=False,
    )

    with TestClient(app):
        assert database_file.is_file()
        assert app.state.repository.root == documents_dir / "queue"
        assert not (documents_dir / "queue" / "web2kindle.sqlite3").exists()


def test_empty_send_and_status_contract(tmp_path: Path) -> None:
    app = create_app(documents_dir=tmp_path, kindle_sender=lambda _path: "message", mount_static=False)
    with TestClient(app) as client:
        assert client.get("/api/send-status").json()["status"] == "idle"

        response = client.post("/api/send", json={})
        assert response.status_code == 400
        assert response.json()["code"] == "invalid_send_target"


def test_missing_content_returns_typed_conflict_without_delivery(tmp_path: Path) -> None:
    sender_calls: list[str] = []
    app = create_app(
        documents_dir=tmp_path,
        kindle_sender=lambda path: sender_calls.append(path) or "message",
        mount_static=False,
    )
    with TestClient(app) as client:
        app.state.repository.upsert_pending(
            ArticleDTO(
                "missing",
                "Missing",
                "en",
                "https://example.com/missing",
                "example.com",
                "2026-09-01T08:30:00Z",
            )
        )

        response = client.post("/api/send", json={"article_id": "missing"})

        assert response.status_code == 200
        assert client.post('/api/send-individuals').json()['status'] == 'started'
        app.state.sender.send_next()
        assert client.get('/api/queue').json()['to_send_articles'] == []
        assert client.get("/api/queue").json()["delivery_articles"][0]["send_error"] == "Article content is missing or unreadable: missing"
        assert sender_calls == []
        assert client.get("/api/queue").json()["article_count"] == 1
        assert client.get("/api/history").json()["bundles"] == []
        assert client.get("/api/send-status").json()["status"] == "idle"
        assert client.post('/api/send', json={'article_id': 'missing'}).json()['status'] == 'queued'
        queue = client.get('/api/queue').json()
        assert queue['delivery_articles'] == []
        assert len(queue['to_send_articles']) == 1
        assert queue['to_send_articles'][0]['send_error'] is None


def test_simulated_send_transitions_database_without_content_or_delivery(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    documents_dir = tmp_path / "documents"
    database_file = tmp_path / "databases" / "simulated.sqlite3"
    sender_calls: list[str] = []
    warnings: list[tuple[object, ...]] = []
    app = create_app(
        documents_dir=documents_dir,
        database_file=database_file,
        simulate_send=True,
        kindle_sender=lambda path: sender_calls.append(path) or "message",
        mount_static=False,
    )
    monkeypatch.setattr(
        "server.api.logger.warning",
        lambda *args, **_kwargs: warnings.append(args),
    )

    class ForbiddenArticleQueue:
        def __getattribute__(self, name: str):
            raise AssertionError(f"simulated send accessed ArticleQueue.{name}")

    with TestClient(app) as client:
        app.state.repository.upsert_pending(
            ArticleDTO(
                "first",
                "First",
                "en",
                "https://example.com/first",
                "example.com",
                "2026-09-01T08:00:00Z",
            )
        )
        app.state.repository.upsert_pending(
            ArticleDTO(
                "second",
                "Second",
                "en",
                "https://example.com/second",
                "example.com",
                "2026-09-01T08:30:00Z",
            )
        )
        app.state.article_queue = ForbiddenArticleQueue()

        response = client.post("/api/send", json={"article_id": "first"})

        assert response.status_code == 200
        assert response.json()["status"] == "queued"
        result = asdict(app.state.sender.send(article_id="first"))
        assert result["status"] == "sent"
        assert result["article_count"] == 1
        assert result["title"] == "First"
        assert result["bundle_id"].startswith("20")
        assert result["sent_at"].endswith("Z")
        assert client.get("/api/queue").json()["article_count"] == 1
        bundles = client.get("/api/history").json()["bundles"]
        assert [article["identifier"] for article in bundles[0]["articles"]] == [
            "first",
        ]
        assert bundles[0]["title"] == "First"
        assert sender_calls == []
        assert client.get("/api/send-status").json()["status"] == "idle"

        log_file = database_file.with_suffix(".simulated-sends.log")
        records = [json.loads(line) for line in log_file.read_text(encoding="utf-8").splitlines()]
        assert records == [{
            "sent_at": result["sent_at"],
            "bundle_id": result["bundle_id"],
            "title": "First",
            "article_count": 1,
            "articles": [{
                "identifier": "first",
                "title": "First",
                "source_url": "https://example.com/first",
            }],
        }]
        _seed(client, "third", "2026-09-01T09:00:00Z")
        draft = client.post("/api/draft-bundles", json={
            "title": "Wieczór — czytanie",
            "article_ids": ["third", "second"],
        }).json()
        sent = client.post("/api/send", json={"draft_bundle_id": draft["bundle_id"]}).json()
        text = log_file.read_text(encoding="utf-8")
        appended = [json.loads(line) for line in text.splitlines()]
        assert appended[0] == records[0]
        assert len(appended) == 2
        assert appended[1]["sent_at"] == sent["sent_at"]
        assert appended[1]["bundle_id"] == sent["bundle_id"]
        assert appended[1]["title"] == "Wieczór — czytanie"
        assert appended[1]["article_count"] == 2
        assert [article["identifier"] for article in appended[1]["articles"]] == ["third", "second"]
        assert "Wieczór" in text

    assert not documents_dir.exists()
    assert any("Send simulation is enabled" in str(args[0]) for args in warnings)
    assert any("Simulated send" in str(args[0]) for args in warnings)


def test_simulated_send_preserves_empty_result(tmp_path: Path) -> None:
    documents_dir = tmp_path / "documents"
    app = create_app(
        documents_dir=documents_dir,
        database_file=tmp_path / "empty.sqlite3",
        simulate_send=True,
        kindle_sender=lambda _path: pytest.fail("sender must not be called"),
        mount_static=False,
    )

    with TestClient(app) as client:
        response = client.post("/api/send", json={"draft_bundle_id": "missing"})
        assert response.status_code == 404
        assert response.json()["code"] == "draft_bundle_missing"

    assert not documents_dir.exists()
    assert not (tmp_path / "empty.simulated-sends.log").exists()


def test_simulated_send_log_failure_does_not_fail_completed_send(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch,
) -> None:
    errors = []
    monkeypatch.setattr("server.service.delivery.logger.exception", lambda *args: errors.append(args))
    app = create_app(documents_dir=tmp_path, simulate_send=True, mount_static=False)
    with TestClient(app) as client:
        log_file = tmp_path / "queue" / "web2kindle.simulated-sends.log"
        log_file.mkdir()  # A directory cannot be opened as an append-only file.
        _seed(client, "a", "2026-09-01T08:00:00Z")
        response = client.post("/api/send", json={"article_id": "a"})
        assert response.status_code == 200
        assert response.json()["status"] == "queued"
        assert client.post('/api/send-individuals').json()['status'] == 'started'
        app.state.sender.send_next()
        assert client.get("/api/queue").json()["article_count"] == 0
        assert len(client.get("/api/history").json()["bundles"]) == 1
        assert client.get("/api/send-status").json()["status"] == "idle"
        assert any("Could not append simulated send" in str(args[0]) for args in errors)


def test_production_frontend_serves_navigation_routes(tmp_path: Path) -> None:
    dist = tmp_path / "dist"
    dist.mkdir()
    html = "<!doctype html><html><body>web2kindle</body></html>"
    (dist / "index.html").write_text(html)
    app = create_app(documents_dir=tmp_path, frontend_dist_dir=dist)
    with TestClient(app) as client:
        for path in ("/", "/history"):
            response = client.get(path)
            assert response.status_code == 200
            assert response.text == html
            assert response.headers["content-type"].startswith("text/html")


def test_production_frontend_missing_build_returns_503(tmp_path: Path) -> None:
    app = create_app(
        documents_dir=tmp_path,
        frontend_dist_dir=tmp_path / "missing-dist",
    )
    with TestClient(app) as client:
        response = client.get("/")
        assert response.status_code == 503
        assert "Frontend build is missing" in response.text


def _seed(client, identifier: str, captured_at: str) -> None:
    client.app.state.repository.upsert_pending(
        ArticleDTO(
            identifier,
            identifier.title(),
            "en",
            f"https://example.com/{identifier}",
            "example.com",
            captured_at,
        )
    )


def test_draft_bundle_endpoints_crud_grouping_and_order(tmp_path: Path) -> None:
    app = create_app(documents_dir=tmp_path, kindle_sender=lambda _p: "m", mount_static=False)
    with TestClient(app) as client:
        repo = app.state.repository
        _seed(client, "a", "2026-09-01T08:00:00Z")
        _seed(client, "b", "2026-09-01T08:01:00Z")
        _seed(client, "c", "2026-09-01T08:02:00Z")

        # Empty bundles are valid reusable destinations.
        response = client.post("/api/draft-bundles", json={"article_ids": []})
        assert response.status_code == 200
        assert response.json()["article_count"] == 0
        initial_empty_bundle_id = response.json()["bundle_id"]

        # Create a bundle from two articles.
        response = client.post(
            "/api/draft-bundles", json={"title": " Reading ", "article_ids": ["b", "a"]}
        )
        assert response.status_code == 200, response.text
        bundle = response.json()
        assert bundle["title"] == "Reading"
        assert [a["identifier"] for a in bundle["articles"]] == ["b", "a"]
        bundle_id = bundle["bundle_id"]

        # Queue reports the bundle and the remaining ungrouped article.
        queue = client.get("/api/queue").json()
        assert queue["article_count"] == 3
        queued_bundle = next(
            candidate for candidate in queue["draft_bundles"] if candidate["bundle_id"] == bundle_id
        )
        assert [a["identifier"] for a in queued_bundle["articles"]] == ["b", "a"]
        assert [a["identifier"] for a in queue["ungrouped_articles"]] == ["c"]

        # Rename.
        response = client.patch(f"/api/draft-bundles/{bundle_id}", json={"title": "Renamed"})
        assert response.json()["title"] == "Renamed"
        # Blank title clears.
        response = client.patch(f"/api/draft-bundles/{bundle_id}", json={"title": "  "})
        assert response.json()["title"] is None

        # Move the ungrouped article into an exact position.
        response = client.patch(
            "/api/articles/grouping",
            json={"article_ids": ["c"], "draft_bundle_id": bundle_id, "position": 1},
        )
        assert [a["identifier"] for a in response.json()["articles"]] == ["b", "c", "a"]

        # Reorder with the complete membership.
        response = client.put(
            f"/api/draft-bundles/{bundle_id}/order", json={"article_ids": ["c", "b", "a"]}
        )
        assert [a["identifier"] for a in response.json()["articles"]] == ["c", "b", "a"]

        # Stale ordering is rejected and changes nothing.
        response = client.put(
            f"/api/draft-bundles/{bundle_id}/order", json={"article_ids": ["c", "b"]}
        )
        assert response.status_code == 409
        assert response.json()["code"] == "stale_ordering"
        still = next(
            candidate
            for candidate in client.get("/api/queue").json()["draft_bundles"]
            if candidate["bundle_id"] == bundle_id
        )
        assert [a["identifier"] for a in still["articles"]] == ["c", "b", "a"]

        # Ungroup one article; bundle keeps the rest.
        response = client.patch(
            "/api/articles/grouping", json={"article_ids": ["c"], "draft_bundle_id": None}
        )
        assert response.json()["status"] == "ungrouped"

        # Move a non-pending article is rejected.
        response = client.patch(
            "/api/articles/grouping", json={"article_ids": ["nope"], "draft_bundle_id": bundle_id}
        )
        assert response.status_code == 409
        assert response.json()["code"] == "article_not_pending"

        # Move remaining members out: the empty bundle is retained.
        client.patch(
            "/api/articles/grouping", json={"article_ids": ["b", "a"], "draft_bundle_id": None}
        )
        empty_bundle = next(
            candidate
            for candidate in client.get("/api/queue").json()["draft_bundles"]
            if candidate["bundle_id"] == bundle_id
        )
        assert empty_bundle["articles"] == []

        # Deleting a bundle ungroups its members.
        bundle_id_2 = client.post(
            "/api/draft-bundles", json={"article_ids": ["a", "b"]}
        ).json()["bundle_id"]
        client.delete(f"/api/draft-bundles/{bundle_id_2}")
        queue = client.get("/api/queue").json()
        assert {candidate["bundle_id"] for candidate in queue["draft_bundles"]} == {
            initial_empty_bundle_id,
            bundle_id,
        }
        assert queue["article_count"] == 3


def test_bundle_send_and_simulated_bundle_send(tmp_path: Path) -> None:
    app = create_app(
        documents_dir=tmp_path,
        kindle_sender=lambda _p: "m",
        mount_static=False,
        simulate_send=True,
    )
    with TestClient(app) as client:
        _seed(client, "a", "2026-09-01T08:00:00Z")
        _seed(client, "b", "2026-09-01T08:01:00Z")
        _seed(client, "solo", "2026-09-01T08:02:00Z")
        bundle = client.post(
            "/api/draft-bundles", json={"title": "My Bundle", "article_ids": ["b", "a"]}
        ).json()

        # Simulated bundle send uses selection, reading order, and the custom title.
        response = client.post("/api/send", json={"draft_bundle_id": bundle["bundle_id"]})
        assert response.status_code == 200, response.text
        result = response.json()
        assert result["status"] == "sent"
        assert result["article_count"] == 2
        assert result["title"] == "My Bundle"
        history = client.get("/api/history").json()["bundles"]
        assert [a["identifier"] for a in history[0]["articles"]] == ["b", "a"]
        assert history[0]["title"] == "My Bundle"

        # Unrelated articles remain pending.
        queue = client.get("/api/queue").json()
        assert queue["article_count"] == 1
        assert [a["identifier"] for a in queue["ungrouped_articles"]] == ["solo"]


def test_send_selectors_and_missing_bundle_errors(tmp_path: Path) -> None:
    app = create_app(documents_dir=tmp_path, kindle_sender=lambda _p: "m", mount_static=False)
    with TestClient(app) as client:
        # Neither selector.
        response = client.post("/api/send", json={})
        assert response.status_code == 400
        assert response.json()["code"] == "invalid_send_target"
        # Both selectors.
        response = client.post("/api/send", json={"article_id": "a", "draft_bundle_id": "b"})
        assert response.status_code == 400
        assert response.json()["code"] == "invalid_send_target"
        # Missing bundle.
        response = client.post("/api/send", json={"draft_bundle_id": "nope"})
        assert response.status_code == 404
        assert response.json()["code"] == "draft_bundle_missing"
        # Non-pending article.
        response = client.post("/api/send", json={"article_id": "ghost"})
        assert response.status_code == 409
        assert response.json()["code"] == "article_not_pending"


def test_one_article_send_resolves_article_title(tmp_path: Path) -> None:
    app = create_app(
        documents_dir=tmp_path,
        kindle_sender=lambda _p: "m",
        mount_static=False,
        simulate_send=True,
    )
    with TestClient(app) as client:
        _seed(client, "a", "2026-09-01T08:00:00Z")
        _seed(client, "b", "2026-09-01T08:01:00Z")
        bundle = client.post(
            "/api/draft-bundles", json={"title": "Named", "article_ids": ["a", "b"]}
        ).json()
        # One-article send uses the article title even from a named bundle is N/A;
        # here a single-article bundle resolves to the article title.
        single = client.post(
            "/api/draft-bundles", json={"title": "Solo Bundle", "article_ids": ["a"]}
        ).json()
        result = client.post("/api/send", json={"draft_bundle_id": single["bundle_id"]}).json()
        assert result["title"] == "A"
        # Untitled multi-article bundle resolves to the timestamp-style title;
        # a single-article bundle always resolves to the article title.
        untitled = client.post(
            "/api/draft-bundles", json={"article_ids": ["b"]}
        ).json()
        result2 = client.post("/api/send", json={"draft_bundle_id": untitled["bundle_id"]}).json()
        assert result2["title"] == "B"


def test_delete_pending_article_and_preserve_history(tmp_path: Path) -> None:
    app = create_app(documents_dir=tmp_path, mount_static=False)
    with TestClient(app) as client:
        for identifier in ('inbox', 'staged', 'batched', 'sent'):
            _seed(client, identifier, '2026-09-01T08:00:00Z')
            write_article(tmp_path / 'queue' / 'pending' / identifier, identifier=identifier)
        client.patch('/api/articles/grouping', json={'article_ids': ['staged'], 'destination': 'to_send'})
        bundle = client.post('/api/draft-bundles', json={'title': 'Batch', 'article_ids': ['batched']}).json()
        sent = next(a for a in app.state.repository.pending_articles().ungrouped_articles if a.identifier == 'sent')
        app.state.repository.finalize_sent(bundle_id='sent-bundle', sent_at='2026-09-01T09:00:00Z', articles=[sent])
        assert client.delete('/api/articles/missing').status_code == 404
        assert client.delete('/api/articles/sent').status_code == 409
        for identifier in ('inbox', 'staged', 'batched'):
            assert client.delete(f'/api/articles/{identifier}').status_code == 200
            assert not (tmp_path / 'queue' / 'pending' / identifier).exists()
        assert client.get('/api/queue').json()['draft_bundles'][0]['article_count'] == 0
        assert bundle['bundle_id'] == client.get('/api/queue').json()['draft_bundles'][0]['bundle_id']
        assert client.get('/api/history').json()['bundles'][0]['articles'][0]['identifier'] == 'sent'


def test_delete_article_rejects_active_send_and_filesystem_failure(tmp_path: Path, monkeypatch) -> None:
    app = create_app(documents_dir=tmp_path, mount_static=False)
    with TestClient(app) as client:
        _seed(client, 'active', '2026-09-01T08:00:00Z')
        _seed(client, 'broken', '2026-09-01T08:00:00Z')
        write_article(tmp_path / 'queue' / 'pending' / 'broken', identifier='broken')
        app.state.repository.ungroup_articles(['active'], to_send=True)
        app.state.repository.mark_sending(['active'])
        assert client.delete('/api/articles/active').status_code == 409
        original = Path.rename
        def fail_rename(path, target):
            if path.name == 'broken':
                raise OSError('disk failure')
            return original(path, target)
        monkeypatch.setattr(Path, 'rename', fail_rename)
        assert client.delete('/api/articles/broken').status_code == 409
        assert app.state.repository.article_exists('broken')
        assert (tmp_path / 'queue' / 'pending' / 'broken').exists()
