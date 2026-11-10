"""Interactive Gmail authorization, kept separate from background delivery."""

from pathlib import Path

from google.auth.exceptions import GoogleAuthError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ["https://www.googleapis.com/auth/gmail.send"]


class GmailAuthorizationError(Exception):
    """Delivery cannot proceed until credentials are repaired."""


def load_credentials(secrets_dir: str | Path = ".") -> Credentials:
    """Load or refresh credentials without starting interactive authorization."""
    token_path = Path(secrets_dir) / "token.json"
    try:
        credentials = Credentials.from_authorized_user_file(str(token_path), SCOPES)
        if not credentials.valid:
            if not (credentials.expired and credentials.refresh_token):
                raise ValueError("Credentials cannot be refreshed")
            credentials.refresh(Request())
            token_path.write_text(credentials.to_json(), encoding="utf-8")
        return credentials
    except (OSError, ValueError, GoogleAuthError) as exc:
        raise GmailAuthorizationError(
            "Gmail credentials are unavailable or could not be refreshed. "
            "Run mise run get_new_token -- --secrets-dir <your-secrets-directory>, "
            "then retry delivery. No email was sent."
        ) from exc


def authorize(secrets_dir: str | Path = ".") -> Path:
    """Run the local OAuth flow and persist its refreshable token."""
    directory = Path(secrets_dir)
    token_path = directory / "token.json"
    flow = InstalledAppFlow.from_client_secrets_file(
        str(directory / "client_secret.json"), SCOPES,
    )
    credentials = flow.run_local_server(port=0)
    token_path.write_text(credentials.to_json(), encoding="utf-8")
    return token_path
