# Architecture

web2kindle captures web articles, packages them as EPUB files, and delivers
them to a Kindle address through Gmail. [MANUAL.md](MANUAL.md) covers
installation and operation; [README.md](README.md) lists development commands.

## System overview

```text
Userscript / bookmarklet
        |
        | POST /queue?{page}
        v
FastAPI application ------------------------------------> React frontend
  |                                                            ^
  |                                                            | /api/*
  v                                                            |
QueueWorkflow -> ArticleQueue -> ContentStore                 |
  |                 |                                         |
  |                 +--> pending article HTML and images ------+
  v
QueueRepository <-> SQLite
  |
  v
QueueSender -> EPUB builder -> Gmail API -> Kindle
```

The application is designed as one local server process per SQLite database.
It uses in-process locks and a single worker thread, so multiple server
processes must not share a database or queue directory.

## Capture and queue state

The installed userscript uses its manager's cross-origin request capability to
submit the current page's HTML to `POST /queue`; no browser CORS configuration
is required. The server extracts readable content, downloads and rewrites
images, then atomically publishes the captured article into the content store.
It upserts the corresponding article metadata into SQLite only after that
capture succeeds.

SQLite is the authority for workflow state and presentation order. It records:

- article metadata and whether an article is in Inbox, To send, a draft bundle,
  an active individual-delivery batch, or a sent bundle;
- draft bundles, their titles, and article order;
- sent-bundle history; and
- individual delivery jobs (staged, ready, sending, or failed), plus the shared
  delivery cooldown and rate-limit attempt count.

The frontend exposes this state as Queue (Inbox, To send, Delivery, and draft
Bundles) and History. It reads `/api/queue`, `/api/history`, and
`/api/send-status`, and changes queue state through the remaining `/api/*`
endpoints. `GET /health` is the lightweight liveness endpoint.

Article files are not reconstructed from the database. A database row may
exist when its content directory is missing, in which case the article remains
visible but a real delivery fails before Gmail is contacted. Conversely,
orphaned directories with no database row are ignored.

## Persistent files

Given `documents-dir`, the default locations are:

| Path | Purpose |
| --- | --- |
| `<documents-dir>/queue/web2kindle.sqlite3` | SQLite workflow state (unless `--database-file` overrides it) |
| `<documents-dir>/queue/pending/<article-id>/` | Captured `article.html`, local images, and metadata for unsent articles |
| `<documents-dir>/queue/sent/<bundle-id>/<article-id>/` | Archived content after a successful real delivery |
| `<documents-dir>/queue/epubs/<bundle-id>/` | Generated EPUB output, retained after delivery |
| `<documents-dir>/queue/.staging/` | Temporary capture directory before publication |

The content-store move to `pending` makes a completed capture visible as a
directory in one operation. After Gmail accepts a real send, SQLite is updated
with the sent bundle and the files are archived under `sent`. An archive failure
is logged but does not roll back a delivery already recorded in SQLite.

## Delivery workflow

Moving an article to **To send** creates a persistent staged delivery job.
Clicking **Send articles** changes the currently staged jobs to ready. The
worker delivers ready jobs oldest first, creating one EPUB and one email per
article. Articles added later remain staged until the next click.

A draft bundle can instead be sent directly. Its articles are packaged into one
EPUB, in the bundle's explicit order. A one-article bundle uses the article
title; a multi-article bundle uses its title or a generated UTC collection
title. Successful sends create a sent-bundle history record and leave empty
draft bundles available for reuse.

`DeliveryWorker` ticks once per second, while `QueueSender` enforces the shared
minimum email interval (60 seconds by default). It persists the next permitted
send time before invoking Gmail, which also guards uncertain outcomes. Gmail
rate limits extend that cooldown with bounded exponential backoff and jitter.
Only one send can execute at a time.

Before a send, the sender marks selected articles as in progress. On startup,
interrupted sends are changed into an error state that asks the user to check
Gmail before retrying, preventing automatic duplicate sends. Content failures,
authorization problems, and uncertain provider outcomes remain visible in
Delivery for an explicit retry. Gmail acceptance is not Kindle-arrival
confirmation.

With `--simulate-send`, the sender updates only SQLite and appends JSON Lines
to `<database-stem>.simulated-sends.log`; it does not read article content,
build an EPUB, archive files, load Gmail credentials, or call Gmail.

## Application composition

`server.api.create_app()` constructs FastAPI and owns process-lifetime
resources. During its lifespan it creates the SQLite engine and repository,
builds `ArticleQueue` and `QueueSender`, recovers interrupted delivery state,
and starts the worker. Shutdown stops the worker before disposing the engine.

The layers have deliberately narrow responsibilities:

- `server/routes.py` defines HTTP endpoints and validation boundaries.
- `server/service/queue.py` exposes `QueueWorkflow`, which coordinates capture, grouping, and user-facing
  delivery operations, translating workflow errors for HTTP responses.
- `server/service/delivery.py` resolves a stable send snapshot, applies pacing,
  builds EPUBs, calls Gmail, and records outcomes.
- `server/queue_repository.py` owns SQLAlchemy reads and transactional state
  transitions.
- `server/article_queue.py` bridges repository metadata with the disk content
  store in `web2kindle/content_store.py`.
- `web2kindle/` contains reusable capture, EPUB, and Gmail code.

New databases receive the current SQLAlchemy metadata through
`Base.metadata.create_all()`. Database upgrades are intentionally unsupported:
use a new database when an existing database needs a schema upgrade.

## Frontend and hosting

FastAPI serves the production Vite build from `frontend/dist`: static assets are
mounted at `/assets`, and `/` plus `/history` return the SPA entry point. If the
build is absent those routes return `503`; API routes remain available.

For frontend development, Vite runs on `127.0.0.1:11000` and proxies `/api`,
`/queue`, and `/health` to FastAPI on `127.0.0.1:11001`. The React
client uses Wouter for its Queue and History routes. Unit tests use Vitest;
Playwright browser tests mock `/api/**`, so they do not need a running FastAPI
server or Gmail credentials.

## Project layout

- `web2kindle/` — reusable capture, content-store, EPUB, and Gmail modules.
- `server/` — FastAPI composition, routes, workflow services, repository, and
  frontend hosting.
- `frontend/` — React/Vite client plus unit and browser tests.
- `bookmarklet/` — userscript and bookmarklet entry points.
- `tests/` — Python unit and API tests.
- `run.py` — local server CLI and runtime configuration assembly.
