# Private instances and upgrades

Python 3.10+ and a browser are sufficient. Keep the framework checkout separate from the destination. Each command creates a new folder and refuses to replace an existing one.

## From a Markdown archive

Run from the framework root. This adapter expects the [Ukrainian format](languages/uk/README.md), one block per headword. It reads the archive and preserves the source and marked target for gap practice. The ID derives from the exact headword. Renaming a headword changes its ID. Repeated headwords stop the build so you can resolve ambiguity separately.

```sh
python3 tools/build.py --summary /path/to/SUMMARY.md --out ../learning-ukrainian/app
python3 -m http.server 8091 --bind 127.0.0.1 --directory ../learning-ukrainian/app
```

Open http://127.0.0.1:8091/ and verify the word count. The compiled deck contains private text. Keep the whole instance private. Raw exports, transcripts and account credentials belong outside the instance.

## From another language

Copy [demo.json](data/demo.json) outside this checkout. Change instance to a unique stable name, keep the desired decks and replace examples. Use a unique language/translation pair per deck, stable card IDs and the [schema](schemas/library.json). The optional target is the exact inflected form to hide. If no target or exact headword occurs, gap mode uses the translation cue. Japanese readings appear after reveal.

```sh
python3 tools/build.py --json ../my-library.json --out ../learning-personal/app
```

Use a dedicated local port per instance. The browser stores reviews and manually added cards under the origin, instance and language pair. Added cards stay local unless you enable owner sync. They never change the published deck. Save the original library alongside your backup. A backup contains added cards, selected video metadata and reviews.

## Practice and portability

All modes share a card schedule. Again waits ten minutes. Hard, Good and Easy multiply the previous interval by 1.2, 2 and 3 with minimums of 1, 2 and 4 days, rounded to whole days. This is a simple scheduler. There is no Anki sync. A voluntary extra review also changes the schedule.

For Anki, create a six-field note type with ID first, then Word, Meaning, Example, Example translation and Source. Show Word on the front and put the answer fields on the back. Use a separate note type per language pair to avoid collisions. Test TSV import on a spare profile before updating notes. TSV excludes scheduling.

## Update safely

1. Save a browser backup and record the current framework commit in the private run log. Keep the previous app and curated source.
2. Download a reviewed framework revision separately. Template copies do not track upstream automatically.
3. Run its builder against your existing source with a fresh output directory. Compare IDs, counts, glosses and source references. Test on a separate port.
4. Serve the verified folder on the previous port to reuse local reviews. Keep instance and language codes unchanged. Restore the backup if moving devices. Roll back by serving the previous folder and restoring its matching backup.
