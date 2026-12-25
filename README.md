# Wayword · Language Learning

[Import from a computer and practice on your phone](LOCAL-PRACTICE.md)

[Import Reverso vocabulary and YouTube sources](SOURCES.md)

[Try the multilingual demo](https://diegoami.github.io/language_learning/) · [Practice Ukrainian](https://diegoami.github.io/language_learning/uk/) · [Set up review sync](cloudflare/README.md)

Build a personal vocabulary library from videos, reading and everyday encounters. Try the included English-backed Ukrainian, Swedish and Japanese decks, then create a private instance for your own material.

## Try it in a minute

Download the repository ZIP, extract it and open [docs/index.html](docs/index.html) locally. GitHub's file viewer shows the source. For reliable browser storage, run this command from the extracted folder and visit http://127.0.0.1:8080/

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Choose a language, filter by source and reveal a card. Rate recall to schedule a review. Try reverse recall, a missing word or listening. Add a word in Library and check Progress. Manage data saves or restores this language's browser history and added words, and exports Anki TSV.

All 36 demo entries are synthetic. Practice works without an account. Listening uses the browser speech engine, which may require an installed voice or use an online service. Skip Listen for sensitive material. Use backups before clearing storage or changing origins.

## Make your own copy

1. Use GitHub's **Use this template** if available, or extract a fresh ZIP into a new private repository. A public fork stays public. Keep personal files out of the public checkout.
2. Follow [Creating a private instance](INSTANCE.md) to build the practice app from a curated Markdown archive or custom JSON.
3. See [Workflows](WORKFLOWS.md) for collecting liked videos, reviewing captions and using Reverso with Anki. These integrations run separately. No account credentials go in the web app.
4. Keep a private [run log](templates/RUNS.md). Record the input revision, outputs and recovery steps.

[Architecture and tools](ARCHITECTURE.md) · [Data locations](DATA.md) · [Decisions](DECISIONS.md) · [Roadmap](ROADMAP.md)

## Publish only the demo

GitHub Pages can serve the public repository from main, /docs. The Ukrainian route includes a separate public vocabulary collection. The static app needs no installation or build server. Rebuild sample data with `python3 tools/build.py --demo`. Check the resulting diff before publishing. Private instances should use loopback or authenticated hosting. Repository visibility alone does not protect a Pages site.

## Verify a build

Run `python3 tools/test_build.py` from the repository root. Tests check the generated demo, marked forms, duplicate IDs and malformed entries. Check the three languages, source filtering, review schedule and backup restore in a fresh browser profile before releasing changes.
