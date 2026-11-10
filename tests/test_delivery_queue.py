from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import Lock

import pytest
from fastapi.testclient import TestClient
from googleapiclient.errors import HttpError
from httplib2 import Response

from conftest import write_article
from server.api import create_app
from server.service.delivery import QueueSender
from server.workflow_errors import QueueSendError
from server.article_queue import ArticleQueue
from server.queue_repository import ArticleDTO, canonical_utc


def add(repository, identifier):
    repository.upsert_pending(ArticleDTO(
        identifier, identifier.title(), 'en', f'https://example.com/{identifier}',
        'example.com', '2026-09-01T08:00:00Z',
    ))


@pytest.fixture
def delivery(repository, queue_root):
    now = [datetime(2026, 11, 9, 10, tzinfo=UTC)]
    calls = []
    sender = QueueSender(
        repository=repository, article_queue=ArticleQueue(queue_root, repository),
        kindle_sender=lambda path: calls.append(path) or 'gmail-id', simulate_send=False,
        simulated_send_log=queue_root / 'simulated.log', send_lock=Lock(), now=lambda: now[0],
    )
    return sender, now, calls


def test_individual_delivery_is_separate_paced_and_does_not_send_inbox(repository, queue_root, delivery):
    sender, now, calls = delivery
    for identifier in ['a', 'b', 'inbox']:
        add(repository, identifier)
        write_article(queue_root / 'pending' / identifier, identifier=identifier)
    repository.ungroup_articles(['a', 'b'], to_send=True)
    sender.start_individual_sends()
    sender.send_next()
    sender.send_next()
    assert len(calls) == 1
    assert repository.pending_articles().to_send_articles == []
    assert repository.pending_articles().delivery_articles[0].identifier == 'b'
    assert len(repository.history()[0].articles) == 1
    now[0] += timedelta(seconds=60)
    sender.send_next()
    assert len(calls) == 2
    assert len(repository.history()) == 2
    assert [article.identifier for article in repository.pending_articles().ungrouped_articles] == ['inbox']
    assert all(bundle.article_count == 1 for bundle in repository.history())


def test_moves_cancel_individual_delivery_and_clear_bundle_membership(repository, delivery):
    sender, _, calls = delivery
    add(repository, 'a')
    bundle = repository.create_draft_bundle(title='Reading', article_ids=['a'])
    repository.ungroup_articles(['a'], to_send=True)
    assert repository.get_draft_bundle(bundle.bundle_id).article_count == 0
    assert len(repository.pending_articles().to_send_articles) == 1
    repository.move_articles_to_bundle(['a'], bundle.bundle_id)
    assert repository.pending_articles().to_send_articles == []
    repository.ungroup_articles(['a'], to_send=True)
    repository.ungroup_articles(['a'])
    sender.send_next()
    assert calls == []
    assert len(repository.pending_articles().ungrouped_articles) == 1


def test_missing_content_needs_retry_without_blocking_other_articles(repository, queue_root, delivery):
    sender, _, calls = delivery
    for identifier in ['a', 'b']:
        add(repository, identifier)
    repository.ungroup_articles(['a', 'b'], to_send=True)
    sender.start_individual_sends()
    sender.send_next()
    assert repository.pending_articles().to_send_articles == []
    assert 'missing' in repository.pending_articles().delivery_articles[0].send_error
    write_article(queue_root / 'pending' / 'b', identifier='b')
    sender.send_next()
    assert len(calls) == 1
    # An error stays queued, but is not silently retried.
    sender.send_next()
    assert len(calls) == 1


def test_rate_limit_backoff_is_shared_and_persistent(repository, queue_root, delivery):
    sender, now, calls = delivery
    for identifier in ['a', 'b']:
        add(repository, identifier)
        write_article(queue_root / 'pending' / identifier, identifier=identifier)
    repository.ungroup_articles(['a'], to_send=True)
    bundle = repository.create_draft_bundle(title='Reading', article_ids=['b'])
    def limited(path):
        calls.append(path)
        raise HttpError(Response({'status': '429', 'retry-after': '600'}), b'{}')
    sender._kindle_sender = limited
    sender.start_individual_sends()
    sender.send_next()
    assert len(calls) == 1
    assert repository.next_send_at() == canonical_utc(now[0] + timedelta(seconds=600))
    assert repository.pending_articles().delivery_articles[0].send_error is None
    sender.send_next()
    assert len(calls) == 1
    with pytest.raises(QueueSendError, match='Next send'):
        sender.send(draft_bundle_id=bundle.bundle_id)
    # A new sender reads the same database cooldown instead of resetting it.
    replacement = QueueSender(
        repository=repository, article_queue=ArticleQueue(queue_root, repository),
        kindle_sender=lambda path: calls.append(path) or 'id', simulate_send=False,
        simulated_send_log=queue_root / 'simulated.log', send_lock=Lock(), now=lambda: now[0],
    )
    replacement.send_next()
    assert len(calls) == 1
    now[0] += timedelta(seconds=600)
    assert replacement.pending_individual_sends == 1
    replacement.send_next()
    assert len(calls) == 2
    assert repository.pending_articles().to_send_articles == []
    with pytest.raises(QueueSendError, match='Next send'):
        replacement.send(draft_bundle_id=bundle.bundle_id)
    now[0] += timedelta(seconds=60)
    replacement.send(draft_bundle_id=bundle.bundle_id)
    assert len(calls) == 3


def test_interrupted_send_is_not_automatically_retried(repository, delivery):
    sender, _, calls = delivery
    add(repository, 'a')
    repository.ungroup_articles(['a'], to_send=True)
    repository.mark_sending(['a'])
    repository.recover_interrupted_sends()
    sender.send_next()
    article = repository.pending_articles().delivery_articles[0]
    assert article.sending_at is None
    assert 'Check Gmail' in article.send_error
    assert calls == []
    repository.ungroup_articles(['a'], to_send=True)
    assert repository.pending_articles().to_send_articles[0].send_error is None


def test_archive_failure_does_not_resend_accepted_mail(repository, queue_root, delivery, monkeypatch):
    sender, now, calls = delivery
    add(repository, 'a')
    write_article(queue_root / 'pending' / 'a', identifier='a')
    repository.ungroup_articles(['a'], to_send=True)
    original_replace = Path.replace
    def fail_move(path, target):
        if path == queue_root / 'pending' / 'a':
            raise OSError('disk error')
        return original_replace(path, target)
    monkeypatch.setattr(Path, 'replace', fail_move)
    sender.start_individual_sends()
    sender.send_next()
    now[0] += timedelta(seconds=60)
    sender.send_next()
    assert len(calls) == 1
    assert len(repository.history()) == 1
    assert repository.pending_articles().article_count == 0


def test_queue_api_is_idempotent_and_protects_in_flight_articles(tmp_path):
    app = create_app(documents_dir=tmp_path, start_sender=False, simulate_send=True, mount_static=False)
    with TestClient(app) as client:
        add(app.state.repository, 'a')
        for _ in range(2):
            response = client.post('/api/send', json={'article_id': 'a'})
            assert response.json()['status'] == 'queued'
        queued = client.get('/api/queue').json()
        assert len(queued['to_send_articles']) == 1
        assert queued['ungrouped_articles'] == []
        app.state.repository.mark_sending(['a'])
        response = client.patch('/api/articles/grouping', json={'article_ids': ['a'], 'destination': 'inbox'})
        assert response.status_code == 409
        app.state.repository.finish_attempt(['a'], None)
        response = client.patch('/api/articles/grouping', json={'article_ids': ['a'], 'destination': 'inbox'})
        assert response.status_code == 200
        app.state.sender.send_next()
        assert client.get('/api/history').json()['bundles'] == []


def test_real_bundle_send_combines_articles_and_reusing_bundle_keeps_history(repository, queue_root, delivery):
    sender, now, calls = delivery
    for identifier in ['a', 'b', 'c']:
        add(repository, identifier)
        write_article(queue_root / 'pending' / identifier, identifier=identifier)
    bundle = repository.create_draft_bundle(title='Reading', article_ids=['b', 'a'])
    result = sender.send(draft_bundle_id=bundle.bundle_id)
    assert result.provider_receipt == 'gmail-id'
    assert len(calls) == 1
    assert [article.identifier for article in repository.history()[0].articles] == ['b', 'a']
    repository.move_articles_to_bundle(['c'], bundle.bundle_id)
    now[0] += timedelta(seconds=60)
    sender.send(draft_bundle_id=bundle.bundle_id)
    assert len(calls) == 2
    assert sorted(item.article_count for item in repository.history()) == [1, 2]


def test_authorization_failure_pauses_delivery_with_actionable_error(repository, queue_root, delivery):
    from web2kindle.gmail_auth import GmailAuthorizationError
    from server.workflow_errors import DeliveryAuthorizationRequired

    sender, now, calls = delivery
    add(repository, 'a')
    write_article(queue_root / 'pending' / 'a', identifier='a')
    repository.ungroup_articles(['a'], to_send=True)
    sender.start_individual_sends()

    def fail(_path):
        calls.append(_path)
        raise GmailAuthorizationError('Run get_new_token, then retry. No email was sent.')

    sender._kindle_sender = fail
    with pytest.raises(DeliveryAuthorizationRequired, match='get_new_token'):
        sender.send(article_id='a')
    assert repository.history() == []
    article = repository.pending_articles().delivery_articles[0]
    assert 'No email was sent' in article.send_error
    now[0] += timedelta(seconds=60)
    sender.send_next()
    assert len(calls) == 1


def test_simulated_delivery_has_no_provider_receipt(repository, delivery):
    sender, _, calls = delivery
    sender._simulate_send = True
    add(repository, 'metadata-only')
    result = sender.send(article_id='metadata-only')
    assert result.status == 'sent'
    assert result.provider_receipt is None
    assert calls == []


def test_restart_preserves_queue_cooldown_and_interruption_error(tmp_path):
    config = dict(documents_dir=tmp_path, start_sender=False, simulate_send=True, mount_static=False)
    first = create_app(**config)
    with TestClient(first) as client:
        for identifier in ['a', 'b']:
            add(first.state.repository, identifier)
            client.post('/api/send', json={'article_id': identifier})
        first.state.repository.mark_sending(['a'])
        first.state.repository.set_cooldown('2100-01-01T00:00:00Z')
    second = create_app(**config)
    with TestClient(second) as client:
        queue = client.get('/api/queue').json()
        assert [item['identifier'] for item in queue['to_send_articles']] == ['b']
        assert [item['identifier'] for item in queue['delivery_articles']] == ['a']
        assert 'Check Gmail' in queue['delivery_articles'][0]['send_error']
        assert queue['to_send_articles'][0]['send_error'] is None
        assert client.get('/api/send-status').json()['next_send_at'] == '2100-01-01T00:00:00Z'
        second.state.sender.send_next()
        assert client.get('/api/history').json()['bundles'] == []


def test_background_loop_requires_send_button(tmp_path):
    from threading import Event
    accepted = Event()
    app = create_app(
        documents_dir=tmp_path, mount_static=False,
        kindle_sender=lambda path: accepted.set() or 'gmail-id',
    )
    with TestClient(app) as client:
        add(app.state.repository, 'a')
        write_article(tmp_path / 'queue' / 'pending' / 'a', identifier='a')
        app.state.repository.ungroup_articles(['a'], to_send=True)
        assert not accepted.wait(1.2), 'Staging an article must not send it'
        assert client.post('/api/send-individuals').json()['status'] == 'started'
        assert accepted.wait(5), 'The user-started batch did not send the article'
        with app.state.send_lock:
            assert len(app.state.repository.history()) == 1


def test_send_button_takes_snapshot_and_does_not_include_later_additions(repository, queue_root, delivery):
    sender, now, calls = delivery
    for identifier in ['a', 'b']:
        add(repository, identifier)
        write_article(queue_root / 'pending' / identifier, identifier=identifier)
    repository.ungroup_articles(['a'], to_send=True)
    assert sender.start_individual_sends().article_count == 1
    assert sender.start_individual_sends().status == 'empty'
    repository.ungroup_articles(['b'], to_send=True)
    sender.send_next()
    now[0] += timedelta(seconds=60)
    sender.send_next()
    assert len(calls) == 1
    assert [item.identifier for item in repository.pending_articles().to_send_articles] == ['b']
    sender.start_individual_sends()
    sender.send_next()
    assert len(calls) == 2


def test_can_stage_and_start_more_articles_while_delivery_is_in_progress(tmp_path):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    entered, release = Event(), Event()
    calls = []

    def deliver(path):
        calls.append(path)
        entered.set()
        assert release.wait(10)
        return 'gmail-id'

    app = create_app(documents_dir=tmp_path, start_sender=False, mount_static=False, kindle_sender=deliver)
    with TestClient(app) as client, ThreadPoolExecutor() as pool:
        for identifier in ['a', 'b']:
            add(app.state.repository, identifier)
            write_article(tmp_path / 'queue' / 'pending' / identifier, identifier=identifier)
        client.post('/api/send', json={'article_id': 'a'})
        client.post('/api/send-individuals')
        future = pool.submit(app.state.sender.send_next)
        try:
            assert entered.wait(5)
            moved = client.patch('/api/articles/grouping', json={'article_ids': ['b'], 'destination': 'to_send'})
            assert moved.status_code == 200
            assert client.post('/api/send-individuals').json()['article_count'] == 1
            assert app.state.sender.pending_individual_sends == 2
            assert client.post('/api/send-individuals').json()['status'] == 'empty'
            assert app.state.sender.pending_individual_sends == 2
            assert client.get('/api/queue').json()['to_send_articles'] == []
            blocked = client.patch('/api/articles/grouping', json={'article_ids': ['a'], 'destination': 'inbox'})
            assert blocked.status_code == 409
            assert len(calls) == 1
        finally:
            release.set()
            future.result(timeout=5)
        assert app.state.sender.pending_individual_sends == 1


def test_cancelling_article_after_clicking_send_skips_it(repository, delivery):
    sender, _, calls = delivery
    add(repository, 'a')
    repository.ungroup_articles(['a'], to_send=True)
    sender.start_individual_sends()
    repository.ungroup_articles(['a'])
    sender.send_next()
    assert sender.pending_individual_sends == 0
    assert calls == []


def test_started_delivery_leaves_staging_and_survives_restart(tmp_path):
    config = dict(documents_dir=tmp_path, start_sender=False, simulate_send=True, mount_static=False)
    first = create_app(**config)
    with TestClient(first) as client:
        add(first.state.repository, 'a')
        client.post('/api/send', json={'article_id': 'a'})
        assert client.post('/api/send-individuals').json()['article_count'] == 1
        assert first.state.repository.pending_articles().to_send_articles == []
        delivering = first.state.repository.pending_articles().delivery_articles
        assert [article.identifier for article in delivering] == ['a']
        assert delivering[0].queued_for_send_at is None
        assert client.get('/api/queue').json()['to_send_articles'] == []
        assert client.get('/api/send-status').json()['pending_individual_sends'] == 1
    second = create_app(**config)
    with TestClient(second) as client:
        assert client.get('/api/queue').json()['to_send_articles'] == []
        assert client.get('/api/send-status').json()['pending_individual_sends'] == 1
        second.state.sender.send_next()
        assert client.get('/api/send-status').json()['pending_individual_sends'] == 0
        assert len(client.get('/api/history').json()['bundles']) == 1


def test_restart_pauses_only_interrupted_article_in_started_batch(tmp_path):
    config = dict(documents_dir=tmp_path, start_sender=False, simulate_send=True, mount_static=False)
    first = create_app(**config)
    with TestClient(first) as client:
        for identifier in ['a', 'b']:
            add(first.state.repository, identifier)
            client.post('/api/send', json={'article_id': identifier})
        client.post('/api/send-individuals')
        first.state.repository.mark_sending(['a'])
    second = create_app(**config)
    with TestClient(second) as client:
        queue = client.get('/api/queue').json()
        assert queue['to_send_articles'] == []
        assert [article['identifier'] for article in queue['delivery_articles']] == ['a', 'b']
        assert 'Check Gmail' in queue['delivery_articles'][0]['send_error']
        assert client.get('/api/send-status').json()['pending_individual_sends'] == 1
        second.state.sender.send_next()
        assert client.get('/api/send-status').json()['pending_individual_sends'] == 0
        assert client.get('/api/history').json()['bundles'][0]['articles'][0]['identifier'] == 'b'
