import argparse
import logging
import os
from pathlib import Path

import uvicorn


def _configure_logging() -> None:
    package_logger = logging.getLogger("web2kindle")
    level_name = os.environ.get("WEB2KINDLE_LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)
    package_logger.setLevel(level)
    package_logger.propagate = False

    if not package_logger.handlers:
        handler = logging.StreamHandler()
        handler.setFormatter(
            logging.Formatter(
                "%(asctime)s %(levelname)s %(name)s: %(message)s"
            )
        )
        package_logger.addHandler(handler)


_configure_logging()


def main(argv=None):
    parser = argparse.ArgumentParser(description="Run the web2kindle server.")
    parser.add_argument(
        "--secrets-dir",
        default=".",
        help="directory containing web2kindle.conf, client_secret.json, and token.json",
    )
    parser.add_argument(
        "--documents-dir",
        default=Path(os.environ.get("WEB2KINDLE_DOCUMENTS_DIR", "documents")),
        type=Path,
        help="directory for queued articles, generated EPUBs, and working files",
    )
    parser.add_argument(
        "--database-file",
        type=Path,
        help="SQLite database file; defaults to <documents-dir>/queue/web2kindle.sqlite3",
    )
    parser.add_argument(
        "--simulate-send",
        action="store_true",
        help="simulate successful sends in SQLite and append a debug log beside the database",
    )
    parser.add_argument("--send-interval-seconds", type=float, default=60, help="Minimum delay between emails (default: 60)")
    args = parser.parse_args(argv)
    os.environ["WEB2KINDLE_SECRETS_DIR"] = args.secrets_dir
    os.environ["WEB2KINDLE_DOCUMENTS_DIR"] = str(
        args.documents_dir.expanduser()
    )

    from server.api import create_app
    from server.settings import ServerSettings

    app = create_app(
        settings=ServerSettings(
            documents_dir=args.documents_dir,
            database_file=args.database_file,
            simulate_send=args.simulate_send,
            send_interval_seconds=args.send_interval_seconds,
        ),
    )
    uvicorn.run(app, host="127.0.0.1", port=11001)


if __name__ == "__main__":
    main()
