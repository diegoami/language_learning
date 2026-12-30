> Earlier workflow. For a new vocabulary app, follow [the current setup](../INSTANCE.md).

# Optional owner-only vocabulary and review sync

The demo is local-only. The [Ukrainian app](https://diegoami.github.io/language_learning/uk/) offers owner sync. On each trusted device choose **Set up sync → Sign in with GitHub**. Connecting merges existing and newly added cards, their examples and reviews, including restored backups. Wait for **Synced** on the computer before opening the phone. Use **Sync now** on the phone to refresh immediately. Manage data also saves a JSON backup.

The Worker asks for no repository permissions. It checks the numeric GitHub ID after OAuth with PKCE and a state cookie. The callback gives the originating tab a single-use ticket valid for 90 seconds. A separate random session token lasts 30 days. D1 stores hashes of tickets and sessions. The GitHub token is used only to look up the account. Sign out revokes this device's session when online and leaves local history intact. Sign back in after expiry.

## Running another instance

1. Serve the static app on an HTTPS origin you control. All projects on the same origin share browser storage. Use a dedicated hostname if other projects are untrusted. Keep a separate instance identifier per library.
2. Create a D1 database. Apply [schema.sql](schema.sql) and deploy [worker.mjs](worker.mjs) as a module with a D1 binding named DB. Set ORIGIN to the exact Pages origin without trailing slash, APP_PATH to the absolute path ending in /, and GITHUB_USER_ID to the allowed numeric ID as a string.
3. Register a dedicated GitHub OAuth App with the page as homepage and the Worker's HTTPS /callback URL as authorization callback. Configure GITHUB_CLIENT_ID as Worker text and GITHUB_CLIENT_SECRET as a Worker secret. Keep both out of the web app. Never store client secrets in Git.
4. Adapt [the page generator](../tools/uk_page.py) to your route, Worker /reviews endpoint and origin. Check the generated shell, matching deck and service worker before publishing. Replace or remove the example /uk directory when adapting the template. Everything in docs is public.
5. Check login in two browser profiles. Rate one card, open Progress in the second profile and sync. Try an offline review after the first page has fully cached, reconnect and check both totals. Review status updates on focus, reconnect, each rating and every minute while visible.

## Data and recovery

Cards are immutable and keyed by owner, library, language pair and card ID. The client sends up to 20 cards per request and reads up to 100 with an independent cursor. Replaying a backup preserves IDs. Independently importing the same word on two offline devices creates separate cards. Only approved cards sync. Raw files, unselected candidates and the full video inventory stay local.

Reviews use a stable event ID. The unique constraint makes retries safe. The client sends up to 40 unacknowledged reviews and pulls up to 200 rows per request using a sequence cursor. Each record contains the card ID, rating, timestamp and interval in days, scoped by owner, instance and language pair. The latest client timestamp determines the schedule, with event ID breaking ties. Keep device clocks accurate. Separate concurrent ratings are retained. The API has no review deletion operation. Restoring a backup merges cloud history again. Keep one active tab per device to avoid racing local writes.

The service worker caches static assets only. Sign-in requires connectivity. Browser storage can be cleared or evicted. Keep periodic backups. Protect all apps hosted on the Pages origin because their scripts can access its local storage. Use the D1 dashboard to revoke all sessions if a device is lost.
