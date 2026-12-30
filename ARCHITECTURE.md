# How an instance works

One private repository configures one target language with English meanings. One GitHub account owns the Worker. Only the public demo is shared. The full app uses a single HTTPS origin for its UI, OAuth callback and API.

```mermaid
flowchart LR
  Browser[Computer or phone] -->|GitHub sign-in| Worker[Cloudflare Worker]
  Worker -->|Private assets and API| Browser
  Worker <-->|Jobs, words and reviews| D1[(D1)]
  Runner[GitHub Actions] -->|OIDC claim and results| Worker
  Runner -->|Optional excerpts| Model[Language model]
  Runner -->|Optional Workers AI request| Worker
```

## Boundaries

| Component | Responsibility |
|---|---|
| [study.json](study.json) and [profile](backend/profile.mjs) | Language, starter deck, prompt language and storage scope. |
| [Build](build.mjs) | Bundles the pinned FSRS library and web assets into the Worker. The separate demo build reads synthetic cards only. |
| [Browser](web/app.js) and [sync client](web/sync.js) | Render practice, highlight targets, persist events locally, upload changes and fetch remote pages. |
| [Worker](backend/worker.mjs) | Restricts sign-in by GitHub user ID, validates sessions and merges review and card feeds. |
| [Inbox](backend/inbox.mjs) | Authorizes the private workflow, manages claims, decisions, exact duplicates and explicit approvals. |
| [Workflow](.github/workflows/process.yml) and [processor](backend/process.mjs) | Parse user-selected sources and optionally request translations, repairs and review suggestions. |
| [Local server](backend/local.mjs) | Runs the same Worker against local SQLite and polls the queue inside Node. It binds to loopback and automatically signs in local requests. |
| [Database schema](backend/schema.sql) | D1 and local SQLite table definitions. |

## Storage and recovery

Raw input stays in the intake table. Proposals are keyed by normalized term and retain their decision. An accepted word has a stable card ID. Refreshing existing jobs or accepting a proposal twice cannot create a second card for that proposal. Archive instead of deleting a card with reviews.

The browser stores ratings and added cards in local storage. Sync sends append-only events with unique IDs. D1 acknowledges them with sequence numbers. Each client replays the same ordered log using [FSRS](backend/scheduler.mjs) with interval fuzz disabled. Settings use the newest update timestamp. Keep device clocks accurate. The timeline is scoped by language and owner, while the import queue and proposals are shared within the database. Allocate a separate database per instance.

A private repository does not make a Pages site private. Never publish personal inputs, session files or database exports to Pages. Use a trusted device, as signing out leaves local copies. Actions reads the queued material during processing. A model provider can receive excerpts only when configured. [Backup and migration instructions](INSTANCE.md#6-back-up-and-move-your-data) distinguish browser exports from database backups.

## Maintain the template

Use Node.js 24. Run `npm ci`, `npm run build`, `npm run demo` and `npm test`. The demo is checked into `docs/practice/` for Pages. Its data comes from [data/demo.json](data/demo.json). Keep that file synthetic. The demo has no login, sync client, queue, model or private deck. For a live deployment, run the private-copy walkthrough and verify the owner login, workflow identity check, a fresh mixed import and two-device sync. Do not copy deployment configuration back to the public repository.
