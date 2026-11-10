import json
from unittest.mock import Mock

import pytest
from google.auth.exceptions import RefreshError

from web2kindle import gmail, gmail_auth
from get_new_token import main


@pytest.mark.parametrize("token", [None, "not json", "{}"])
def test_unusable_token_never_starts_authorization_or_sends(tmp_path, monkeypatch, token):
    monkeypatch.setenv("WEB2KINDLE_SECRETS_DIR", str(tmp_path))
    (tmp_path / "web2kindle.conf").write_text(
        "[web2kindle]\ngmail_address=sender@example.com\nkindle_address=reader@example.com\n"
    )
    if token is not None:
        (tmp_path / "token.json").write_text(token)
    flow = Mock(side_effect=AssertionError("Interactive authorization attempted"))
    build = Mock(side_effect=AssertionError("Gmail transport attempted"))
    monkeypatch.setattr(gmail_auth.InstalledAppFlow, "from_client_secrets_file", flow)
    monkeypatch.setattr(gmail, "build", build)

    with pytest.raises(gmail_auth.GmailAuthorizationError, match="get_new_token"):
        gmail.send_to_kindle("unused.epub")
    flow.assert_not_called()
    build.assert_not_called()


@pytest.mark.parametrize("state", ["valid", "expired", "unrefreshable", "refresh_failed"])
def test_loading_and_refreshing_existing_credentials(tmp_path, monkeypatch, state):
    credentials = Mock(
        valid=state == "valid", expired=state != "valid",
        refresh_token=None if state == "unrefreshable" else "refresh-token",
    )
    credentials.to_json.return_value = '{"refreshed": true}'
    if state == "refresh_failed":
        credentials.refresh.side_effect = RefreshError("revoked")
    monkeypatch.setattr(
        gmail_auth.Credentials, "from_authorized_user_file", Mock(return_value=credentials),
    )
    if state in {"unrefreshable", "refresh_failed"}:
        with pytest.raises(gmail_auth.GmailAuthorizationError):
            gmail_auth.load_credentials(tmp_path)
        assert not (tmp_path / "token.json").exists()
    else:
        assert gmail_auth.load_credentials(tmp_path) is credentials
        if state == "expired":
            credentials.refresh.assert_called_once()
            assert json.loads((tmp_path / "token.json").read_text()) == {"refreshed": True}
        else:
            credentials.refresh.assert_not_called()


def test_token_command_explicitly_authorizes_in_requested_directory(tmp_path, monkeypatch):
    flow = Mock()
    flow.run_local_server.return_value.to_json.return_value = '{"token": "new"}'
    factory = Mock(return_value=flow)
    monkeypatch.setattr(gmail_auth.InstalledAppFlow, "from_client_secrets_file", factory)

    main(["--secrets-dir", str(tmp_path)])

    factory.assert_called_once_with(str(tmp_path / "client_secret.json"), gmail_auth.SCOPES)
    flow.run_local_server.assert_called_once_with(port=0)
    assert json.loads((tmp_path / "token.json").read_text()) == {"token": "new"}


def test_gmail_transport_returns_provider_receipt(tmp_path, monkeypatch):
    monkeypatch.setenv("WEB2KINDLE_SECRETS_DIR", str(tmp_path))
    (tmp_path / "web2kindle.conf").write_text(
        "[web2kindle]\ngmail_address=sender@example.com\nkindle_address=reader@example.com\n"
    )
    publication = tmp_path / "article.epub"
    publication.write_bytes(b"publication")
    credentials = Mock()
    monkeypatch.setattr(gmail, "load_credentials", Mock(return_value=credentials))
    service = Mock()
    send = service.users.return_value.messages.return_value.send
    send.return_value.execute.return_value = {"id": "gmail-message-id"}
    build = Mock(return_value=service)
    monkeypatch.setattr(gmail, "build", build)

    assert gmail.send_to_kindle(str(publication)) == "gmail-message-id"

    build.assert_called_once_with("gmail", "v1", credentials=credentials)
    assert send.call_args.kwargs["userId"] == "me"
    assert send.call_args.kwargs["body"]["raw"]
