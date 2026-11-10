# User manual

Set up web2kindle, collect articles, and send them to your Kindle.
See [README.md](README.md) for a project overview and development commands, and
[ARCHITECTURE.md](ARCHITECTURE.md) for the system design.

## Requirements

* Gmail account and a Google Cloud project with the Gmail API enabled
* Kindle Send-to-Kindle email address
* Python 3.14 and [uv](https://docs.astral.sh/uv/getting-started/installation/)
* Node.js 24 LTS or newer and [pnpm](https://pnpm.io/installation) 11.25

[mise](https://mise.jdx.dev/getting-started/) can install the complete development
toolchain declared in `mise.toml`. Without mise, install Python, Node.js, uv, and
pnpm separately.

## Install dependencies

From the repository root, install the toolchain and both sets of dependencies:

```console
mise install
uv sync
pnpm --dir frontend install --frozen-lockfile
```

`uv sync` installs the Python backend and development dependencies. The pnpm
command separately installs the React frontend dependencies from
`frontend/pnpm-lock.yaml`. If you are not using mise, run the last two commands
after installing the required tools manually.

## Preparation

### Kindle account

Go to Amazon's **Manage Your Content and Devices** settings. Under **Personal Document Settings**, add your Gmail address to the **Approved Personal Document E-mail List** and note your Kindle address under **Send-to-Kindle E-Mail Settings**.

### Gmail account

Follow Google's [Gmail API Python quickstart](https://developers.google.com/workspace/gmail/api/quickstart/python) to enable the Gmail API, configure the OAuth consent screen, and create a **Desktop app** OAuth client.

Keep the downloaded client JSON and generated token outside the repository so tools
working in this checkout cannot read them. For example, create a private directory
elsewhere and point web2kindle at it:

```console
mkdir -p ~/.secrets
chmod 700 ~/.secrets
mise run get_new_token -- --secrets-dir ~/.secrets
```

The authorization flow creates `token.json` in that directory.
Delivery refreshes existing credentials automatically but never opens an authorization
browser. If credentials are missing, invalid, or cannot be refreshed, run the token
command again and explicitly retry the affected delivery.

## Usage

Copy and edit the configuration file in the same private directory:

```console
cp web2kindle.conf.template ~/.secrets/web2kindle.conf
```

Create a directory outside the checkout for generated files and run the server
with both external directories:

```console
mkdir -p ~/.local/share/web2kindle
mise run serve -- --secrets-dir ~/.secrets --documents-dir ~/.local/share/web2kindle
```

If `--secrets-dir` is omitted, the current working directory is used for
backwards compatibility. If `--documents-dir` is omitted, the existing
`documents` directory is used. `WEB2KINDLE_DOCUMENTS_DIR` can also provide the
default documents directory. By default SQLite is stored at
`<documents-dir>/queue/web2kindle.sqlite3`; pass `--database-file PATH` to use a
different database without changing where article content is stored.

To verify that the server and VS Code port forwarding are reachable, open
<http://127.0.0.1:11001/health> in the browser or run:

```console
curl http://127.0.0.1:11001/health
```

The response should be `{"status":"ok"}`.

### Open the application

Build the frontend from the repository root:

```console
mise run frontend-build
```

With the server running, open <http://127.0.0.1:11001/>.

### Userscript

The userscript uses its manager's cross-origin request API to reach the local
web2kindle server without enabling CORS.

1. Install [`bookmarklet/userscript.js`](bookmarklet/userscript.js) with Violentmonkey.
2. Create an **Add to Kindle queue** bookmark whose URL is the contents of [`bookmarklet/bookmarklet_userscript.js`](bookmarklet/bookmarklet_userscript.js).
3. Create a **Open Kindle queue** bookmark whose URL is the contents of [`bookmarklet/bookmarklet_send_userscript.js`](bookmarklet/bookmarklet_send_userscript.js).
The bookmarks only dispatch events to the installed userscript. After updating
`userscript.js`, replace or reinstall its installed copy in Violentmonkey as
well; changing the bookmark URLs does not update the userscript logic.

When upgrading from the older `http://tampermonkey.net/` namespace, remove or
disable that installed copy before installing the current `web2kindle`
version. Otherwise both scripts may react to the same bookmark event.

Click **Add to Kindle queue** to collect an article in **Inbox**. The **Open
Kindle queue** bookmark opens the application, where you can organize articles:

- **Inbox** holds new articles until you decide what to do with them.
- **To send** stages articles for individual delivery. Click **Send articles**
  to send the articles currently there, each as its own EPUB and email, oldest first.
- **Bundles** lets you assemble, name, and reorder optional collections. Click
  **Send** on a bundle to deliver its articles together in one EPUB.

Move articles with drag-and-drop or the **Move to…** menu. **Cancel** returns a
queued article to Inbox before delivery starts. Deleting a bundle also returns
its articles to Inbox. Successful deliveries appear in History.

The **Queue current article for delivery** bookmark captures the current page
straight into **To send**. It waits there until you click **Send articles**.

The server sends one email at a time, with a minimum interval of 60 seconds.
Configure this with `mise run serve -- --send-interval-seconds 120`. Bundle
sending respects the same cooldown; its Send button becomes available when the
cooldown ends. Articles added to To send after clicking Send articles wait for
the next click. Starting a batch empties To send and moves those articles into
Delivery status. Active deliveries are saved in SQLite and resume after a server restart.
You can keep moving articles into To send and click Send articles again while
earlier deliveries are running. New submissions join the same paced delivery queue.
Run one server process per database.

Gmail rate-limit responses delay further sending and retry automatically with
backoff. Other errors stay visible in Delivery status rather than returning to
To send. Use **Retry** to mark an article ready again,
then click **Send articles**. If delivery was
interrupted or its outcome is uncertain, check Gmail before retrying to avoid a
duplicate. Queued articles send only while the server is running. Gmail acceptance
does not confirm arrival on the Kindle.

Collection EPUBs open on an inline table of contents and use the bundle title,
or a UTC timestamped title when untitled. Individual EPUBs use the article title.

## Seeded UI data and simulated sends

Generate a disposable SQLite database containing deterministic queue
and history records:

```console
mise run seed-database -- /tmp/web2kindle-ui.sqlite3
```

The generator creates only the database file. It refuses to replace an existing
file unless `--force` is supplied. Start the server with that database and enable
send simulation:

```console
mise run serve -- --database-file /tmp/web2kindle-ui.sqlite3 --simulate-send
```

`--simulate-send` changes pending rows into a sent bundle so the complete UI flow
can be exercised. It does not read or move article files, build an EPUB, load
Gmail credentials, or contact Gmail. It still mutates the selected database, so
use it only with data whose queue state may be changed.
Each successful simulated send appends a UTF-8 JSON line to
`<database-stem>.simulated-sends.log` beside the selected database, recording its
UTC timestamp, bundle ID and title, and ordered article IDs, titles, and URLs.
The server prints the log path at startup.

