# Set up a private vocabulary app

Start with the [local walkthrough](README.md#run-the-full-app-locally). For cross-device study, the same web app runs behind GitHub sign-in on your own Cloudflare Worker. One D1 database stores your imports, decisions, vocabulary and review history. GitHub Actions handles the queue. A language model is optional.

## 1. Create your copy and choose a language

1. [Use the template](https://github.com/diegoami/language_learning/generate). Create a **private** repository with the default branch named **main**. Use **Use this template** instead of a public fork. Leave Pages disabled for the private copy.
2. Install [Node.js 24](https://nodejs.org/), Git and the [GitHub CLI](https://cli.github.com/). Sign in as the GitHub user who will study. The setup command makes this account the sole owner.
3. In a POSIX shell, replace the example values below. Use the same short lowercase name for the Worker and database. Run all subsequent commands from your clone.

```sh
gh auth login
REPO=your-handle/learn-swedish
APP=my-swedish-study
gh repo clone "$REPO" "$APP"
cd "$APP"
npm ci
npm test
```

Edit [study.json](study.json). Set `includeDemoCards` to `false` for a clean library. Commit and push your language choice so the processor and Worker agree.

```sh
git add study.json
git commit -m "Choose study language"
git push origin main
```

Skip the commit if keeping the defaults. The profile controls the queue language, prompts, speech, highlighting and progress scope. Keep it stable after starting. To study two languages, repeat this setup with separate resources.

## 2. Create the Worker and D1 database

Create a Cloudflare account and enable a **workers.dev** subdomain in Workers & Pages. Wrangler is installed by `npm ci`. Authenticate with your own Cloudflare account, create a fresh database and copy the UUID printed by the create command.

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 create "$APP"
DB_ID=replace-with-the-database-uuid
npm run configure -- "$REPO" "$APP" "$DB_ID"
npx wrangler d1 execute "$APP" --remote --file=backend/schema.sql
npm run deploy
```

The configuration command checks private visibility, write access and branch, reads your numeric GitHub user ID and repository ID, and writes a gitignored `wrangler.json`. Check the reported user and repository. No token goes in that file. Deployment builds the client and Worker. Copy the HTTPS address Wrangler prints. Use the **origin only**, without a path or trailing slash.

```sh
ORIGIN=https://my-swedish-study.your-subdomain.workers.dev
printf '%s\n' "$ORIGIN/study/" "$ORIGIN/callback"
```

The Worker can display a login page at this stage. Sign-in requires the next step.

## 3. Restrict sign-in to yourself

Open [GitHub → Settings → Developer settings → OAuth Apps → New OAuth App](https://github.com/settings/applications/new). Register a separate app for this Worker.

| GitHub field | Value |
|---|---|
| Application name | A name you recognize, such as My Swedish Study |
| Homepage URL | The first printed URL, ending in `/study/` |
| Authorization callback URL | The second printed URL, ending in `/callback` |

GitHub shows a Client ID. Generate a client secret and copy it while visible. Run these commands separately and paste each value at its private prompt.

```sh
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
```

Open the homepage and sign in. The Worker checks your numeric GitHub ID. Only the owner can load the study app and sync. No GitHub personal access token or Cloudflare API key needs to be stored in Actions. The OAuth credentials belong exclusively to the Worker.

## 4. Connect the import queue

In the private repository open **Settings → Actions → General**. Allow Actions and the official checkout and setup-node actions. Under **Settings → Environments** create an environment named **study**. If your plan does not offer environments for private repositories, remove the `environment: study` line from [process.yml](.github/workflows/process.yml) and use repository-level Actions secrets and variables throughout. Push that change before continuing.

Create the **repository** variable `STUDY_ORIGIN` under **Settings → Secrets and variables → Actions → Variables**, or run

```sh
gh variable set STUDY_ORIGIN --repo "$REPO" --body "$ORIGIN"
```

Keep this variable at repository level. GitHub checks it before starting the job. The Worker checks a short-lived GitHub OIDC identity against the configured private repository, numeric repository ID, filename, branch and event. Keep the workflow at `.github/workflows/process.yml` and retain `id-token: write`. No shared queue password is needed.

1. Open **Actions → Process vocabulary → Run workflow** on **main**. Select **check_model** and run it. In manual mode the log confirms the Worker connection without claiming a task.
2. Paste the [three-line example](README.md#run-the-full-app-locally) under **Sources → Import unstructured**. Use a word outside your starter deck.
3. Run the workflow again with **check_model** unchecked. Alternatively wait for the hourly run at minute 17 UTC. GitHub can delay schedules. One run handles up to five queued jobs.
4. Refresh **Queue**. Open **Inbox**, approve the word and wait for **Synced**. On the phone, open the same Worker homepage, sign in and find it in **Library**. Rate it once. Return to the computer and check **Progress** after syncing.

Hourly runs consume Actions minutes, even for an empty queue. Remove the two schedule lines from the workflow for manual runs only. Environment approval rules can pause scheduled runs.

## 5. Optional automatic translations

Manual mode needs no model. For automation, choose **one** row. Set variables and secrets under **Settings → Environments → study**. With repository-only configuration, use **Settings → Secrets and variables → Actions**. Keep the model key in the **secrets** section. Model availability, cost, data retention and rate limits depend on the provider.

| Variable `LLM_PROVIDER` | Secret | Model configuration |
|---|---|---|
| `manual` | None | Fill missing fields in Inbox. Default when no provider or key is configured. |
| `openrouter` | `OPENROUTER_API_KEY` | Set `LLM_MODEL` to a supported `provider/model` ID. Optionally set `LLM_REVIEW_MODEL` for a second pass. |
| `openai` | `LLM_API_KEY` | Set `LLM_MODEL` to a chat model with JSON output. |
| `opencode-go` | `OPENCODE_GO_API_KEY` | Set `OPENCODE_GO_MODEL` to a bare model ID supported by your plan. |
| `cloudflare` | None | Enable the Workers AI binding as described below. |

For Workers AI, rerun `npm run configure -- "$REPO" "$APP" "$DB_ID" --ai` and `npm run deploy`. Check that the [configured Workers AI model](backend/inbox.mjs) is available on your account. Other providers run from Actions. For local testing, export the corresponding provider variable and key in your shell before `npm start`. The local server has no Workers AI binding. No dotenv file is automatically loaded.

Run **check_model** again before importing personal material. It uses a synthetic example. Automatic processing sends vocabulary and relevant sentence excerpts to your selected provider. A second review model receives both input and draft. Use manual mode for sensitive data. If a translation fails, use **Queue → Retry missing translations & examples** after correcting the configuration. Existing approvals and rejections persist.

## 6. Back up and move your data

- **Move a practice library** by choosing **Manage data → Save backup** in the old browser. Open the same language on the new instance, save its current backup, then restore the file and wait for **Synced**. This replaces that browser's local state. The cloud merges cards and events by ID. Start with an empty destination to avoid independently created copies. Demo and legacy backups have different scopes.
- **Preserve the complete hosted database** before changes. Run `mkdir -p private` and then `npx wrangler d1 export "$APP" --remote --output=private/study-backup.sql`. Protect the export as sensitive data. It includes source text, decisions and session records. Never commit it or use it to seed another user's app.
- A browser backup excludes source jobs, rejected proposals and the bundled starter cards. Anki TSV contains vocabulary only. Keep the same starter card IDs if moving progress.
- **Update** with `npm ci`, `npm test`, any documented database migrations and `npm run deploy`. Push updated processor code and profile to your private main branch. Template updates do not propagate automatically. Recreate the ignored Wrangler file with the same identifiers on a new computer.

## Troubleshooting

| Symptom | Check |
|---|---|
| Sign-in returns to setup or is denied | Exact Worker hostname and callback URL, both Worker secrets, and the GitHub account used during configuration. |
| Run skipped or waiting | Private repository, main branch, repository-level STUDY_ORIGIN and environment approval rules. |
| Worker rejects a run | Confirm the origin has no path. After a rename, rerun configure with the new repository name and redeploy. Keep the workflow filename and permissions. |
| Words stay pending | In manual mode supply the English meaning yourself. Otherwise check the synthetic test and provider quota. |
| No cards appear | Wait for sync, remove the practice source filter and check the new-card limit. Mixed imports require Inbox approval. |
| Two devices disagree | Use the same Worker origin and practice mode. Choose **Manage data → Sync now** on both. Local development, the public demo and hosted study have separate storage. |
