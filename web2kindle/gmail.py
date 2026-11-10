import base64
import configparser
import json
import logging
import os
from email import encoders
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path
from dataclasses import dataclass

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from .gmail_auth import load_credentials

logger = logging.getLogger(__name__)

@dataclass(frozen=True, slots=True)
class GmailDeliveryError:
    """Provider failure details that delivery policy needs to make a decision."""

    status: int
    retry_after: str | None
    rate_limited: bool
    uncertain: bool


def translate_gmail_error(error: Exception) -> GmailDeliveryError | None:
    """Translate Google SDK details without exposing them to delivery policy."""
    if not isinstance(error, HttpError):
        return None
    reasons: set[str | None] = set()
    try:
        payload = json.loads(error.content)
        reasons = {item.get("reason") for item in payload.get("error", {}).get("errors", [])}
    except (ValueError, TypeError, AttributeError):
        pass
    status = error.resp.status
    rate_limited = status == 429 or (status == 403 and bool(reasons & {
        "rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded",
    }))
    return GmailDeliveryError(
        status=status,
        retry_after=error.resp.get("retry-after"),
        rate_limited=rate_limited,
        uncertain=status >= 500,
    )


def create_message_with_attachment(sender, to, subject, message_text, filename):
    message = MIMEMultipart()
    message["to"] = to
    message["from"] = sender
    message["subject"] = subject

    msg = MIMEText(message_text)
    message.attach(msg)

    with open(filename, "rb") as attachment:
        # Add file as application/octet-stream
        # Email client can usually download this automatically as attachment
        part = MIMEBase("application", "octet-stream")
        part.set_payload(attachment.read())

    part.add_header(
        "Content-Disposition", "attachment", filename=os.path.basename(filename)
    )

    encoders.encode_base64(part)
    message.attach(part)

    return {"raw": base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")}


def send_to_kindle(file_name: str) -> str:
    secrets_dir = Path(os.environ.get("WEB2KINDLE_SECRETS_DIR", "."))
    config_path = secrets_dir / "web2kindle.conf"

    config = configparser.ConfigParser()
    try:
        if not config.read(config_path):
            logger.error("Cannot send article: web2kindle.conf is missing")
            raise RuntimeError("web2kindle.conf is missing")
        sender = config["web2kindle"]["gmail_address"]
        recipient = config["web2kindle"]["kindle_address"]
    except (configparser.Error, KeyError, UnicodeError):
        logger.error("Cannot send article: web2kindle.conf is invalid")
        raise RuntimeError("web2kindle.conf is invalid")

    creds = load_credentials(secrets_dir)

    try:
        service = build("gmail", "v1", credentials=creds)

        msg = create_message_with_attachment(
            sender,
            recipient,
            "",
            "",
            file_name,
        )

        response = service.users().messages().send(userId="me", body=msg).execute()
        logger.info("Sent article to Kindle: message_id=%s", response["id"])
        return response["id"]

    except HttpError:
        logger.exception("Failed to send article through Gmail")
        raise
