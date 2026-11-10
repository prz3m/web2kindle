# Architecture

web2kindle collects articles into EPUBs and sends them to Kindle through Gmail.
See [MANUAL.md](MANUAL.md) for installation, configuration, and usage, and
[README.md](README.md) for development commands.

## Components

The userscript captures articles and submits them to the local FastAPI server.
The React frontend provides Inbox, To send, Bundles, and History views. The
backend stores queue state in SQLite and article content on disk, builds EPUBs,
and sends them through Gmail.

The server sends one email at a time through a paced delivery queue. Active
deliveries persist in SQLite and resume after a server restart. Run one server
process per database.

## Queue files and persistence

Prepared articles are stored under `<documents-dir>/queue/pending`. After a
successful send they are moved under `<documents-dir>/queue/sent/<bundle-id>`.
Generated EPUBs are kept under `<documents-dir>/queue/epubs`.

On startup, the server creates the current schema in a fresh SQLite database.
Existing databases are not migrated; use a new database for this version. SQLite is the
authority for pending and sent state. Article directories that have no database
record are ignored, and missing directories do not remove database records.
Article HTML and images remain on disk and are required only for normal sends.
A normal send fails before contacting Gmail if required content is unavailable.

## Frontend hosting and testing

FastAPI serves the production frontend build. During development, the Vite dev
server proxies `/api`, `/queue`, `/send`, and `/health` to the local
API. Browser end-to-end tests mock `/api/**` and do not require Gmail credentials
or a live FastAPI process.

## Project layout

* `web2kindle/` is the reusable article capture, EPUB publication, and Gmail
  transport library.
* `server/` owns the FastAPI application, queue filesystem state, delivery policy,
  database persistence, and frontend hosting integration.
* `frontend/` contains the React client and its unit and browser tests.
* `migrations/` contains Alembic database migrations.
* `bookmarklet/` contains the userscript and bookmarklet entry points.
* `tests/` contains the Python test suite.
