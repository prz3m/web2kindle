import argparse
from pathlib import Path

from web2kindle.gmail_auth import authorize


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Authorize web2kindle to send mail through Gmail."
    )
    parser.add_argument(
        "--secrets-dir",
        default=Path("."),
        type=Path,
        help="directory containing client_secret.json and token.json",
    )
    args = parser.parse_args(argv)
    authorize(args.secrets_dir)


if __name__ == "__main__":
    main()
