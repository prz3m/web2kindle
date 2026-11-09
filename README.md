# web2kindle

Collect articles into an EPUB and send it to your Kindle.

## Why?

There are many apps which do the same. The problem begins if the article has many images in it - they are often not included. With this script, all images are attached.

## Documentation

- [User manual](MANUAL.md): requirements, installation, account setup, running the
  server, collecting articles, sending to Kindle, and simulated sends.
- [Architecture](ARCHITECTURE.md): components, storage, frontend hosting, and
  project layout.

## Development

Install the toolchain and dependencies from the repository root:

```console
mise install
mise exec -- uv sync
mise exec -- pnpm --dir frontend install --frozen-lockfile
```

Follow the [manual](MANUAL.md#usage) to start the API on `127.0.0.1:11001`.
For frontend hot reloading, run `mise run frontend-dev` and open
<http://127.0.0.1:11000/>.

Run checks and build the production frontend:

```console
mise run frontend-test
mise run frontend-build
mise run pytest
```

Install Playwright's Chromium browser and its system dependencies once, then run
the browser tests (installing system dependencies on Linux may require sudo):

```console
mise exec -- pnpm --dir frontend exec playwright install --with-deps chromium
mise run e2e
```

See the [manual](MANUAL.md#seeded-ui-data-and-simulated-sends) for disposable UI
fixtures and simulated sends without Gmail.
