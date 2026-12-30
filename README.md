# Language Learning

Turn words and sentences you encounter into a personal practice deck. Import on your computer, review on your phone, and keep both devices in sync.

**[Try the public demo](https://diegoami.github.io/language_learning/practice/)** · **[Create a private copy](https://github.com/diegoami/language_learning/generate)** · **[Set up your instance](INSTANCE.md)**

The demo contains 36 synthetic cards across Swedish, Japanese and Ukrainian. Choose a language, reveal a card and rate your recall. The demo keeps changes in this browser. You can export a backup or an Anki TSV.

## Choose where to start

| Goal | Start here | What you need |
|---|---|---|
| Try FSRS and the four practice modes | [Browser demo](https://diegoami.github.io/language_learning/practice/) | A browser |
| Import your first words and review suggestions | [Local setup](#run-the-full-app-locally) | Node.js 24 and npm |
| Sync between your computer and phone | [Hosted setup](INSTANCE.md) | Private GitHub repository, Actions, GitHub OAuth, Cloudflare Worker and D1 |
| Add automatic translations and examples | [Choose a model](INSTANCE.md#5-optional-automatic-translations) | One supported provider |

## Run the full app locally

Use **Use this template → Create a new repository**, select **Private**, then clone your copy. From its root run

```sh
npm ci
npm start
```

Open [local study](http://127.0.0.1:8789/study/). The full app starts with Swedish demo cards and works without credentials. Keep this server on your own machine. It signs you in automatically and saves its own SQLite database under `.local/`.

1. Choose **Sources → Import unstructured** and paste the three lines below.
2. Select **Send to Inbox**. The local queue checks for tasks every few seconds.
3. Open **Inbox**, review the translation and click **Add to practice**.
4. Open **Practice**, select **Unstructured** as the source, then reveal and rate the card. Reload and check **Progress**.

```text
nyckel
key
Jag har en nyckel.
```

## Choose your language

Edit [study.json](study.json) before starting your library. Restart the server after a change. For a Japanese deck with no starter cards use

```json
{
  "language": "ja",
  "name": "Japanese",
  "includeDemoCards": false
}
```

The app teaches a target language with English meanings. Demo cards are available for `sv` (Swedish), `ja` (Japanese) and `uk` (Ukrainian). For another language, supply its language tag and English name, then set `includeDemoCards` to `false`. Start an empty deck in **Sources** or **Library → Add word**. Speech depends on your browser's installed voices.

Each hosted instance has one owner and one target language. Use a separate private copy, Worker, OAuth app and D1 database for each language. Never point a second language at an existing queue. Local and hosted data are separate. [Move your vocabulary and reviews](INSTANCE.md#6-back-up-and-move-your-data) when ready.

## The daily workflow

| Source | Example | What happens |
|---|---|---|
| Words | `nyckel`, one expression per line | Translated words enter practice directly. Missing meanings stay in the Inbox. |
| Sentences | `Jag har en **nyckel**.` | You choose the targets. The original sentence and marked position are kept. |
| Unstructured | Reverso text, notes or a spreadsheet export | Candidates wait for your decision. |

Review with Flashcards, Reverse, Fill the gap or Listening. New words come first. FSRS spaces repetitions by at least a day in the same mode. There is no daily card limit. **Progress** controls retention. There is no Anki account requirement.

[Import examples and review decisions](WORKFLOWS.md) · [Architecture and data boundaries](ARCHITECTURE.md) · [Configuration and troubleshooting](INSTANCE.md)

The older Pages app and command-line workflow remain available for existing users. [Legacy notes](LEGACY.md) explain which files belong to that version. The current application is built from `web/`, `backend/`, `study.json` and the synthetic fixture in `data/demo.json`.
