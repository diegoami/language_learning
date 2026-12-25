# Shared workflows

## Select a language

Install the [collector](https://github.com/diegoami/vocabulary_collector#install). Copy a [sample configuration](profiles/uk-en.toml) to a private location outside Git. Set absolute paths for an archive containing SUMMARY.md and a separate private data directory. Use a fresh shell. Command-line options and environment variables take precedence over TOML, including export, subtitle and account settings. Check the [configuration reference](https://github.com/diegoami/vocabulary_collector/blob/main/docs/configuration.md).

```bash
export VOCABULARY_CONFIG_FILE="$HOME/.config/vocabulary-collector/uk-en.toml"
vocabulary-collector doctor
```

Before switching languages, check the selected file, archive, data directory and account. Changing only the target language can mix manual decisions between inventories. If using multiple accounts for the same pair, give each account its own configuration and working directory.

## Collect and review

Use a private likes snapshot from the intended account. A multilingual video may qualify for several archives. Review it independently in each.

```bash
vocabulary-collector youtube inventory --from /private/path/liked.json
vocabulary-collector youtube classify --review
vocabulary-collector youtube report
vocabulary-collector youtube subtitles
```

For a live refresh, substitute `vocabulary-collector youtube collect --profile PROFILE` for offline import after [checking account identity](https://github.com/diegoami/vocabulary_collector/blob/main/docs/youtube.md). Preview subtitle availability with `youtube subtitles --discover --limit 20` under the same CLI. Use `--apply` only for intended downloads. Check partial results. A translated caption alone does not establish spoken language. The collector documents title and transcript detection for Ukrainian, Russian and English. Review other languages manually until verified.

## Curate vocabulary

Read a selected caption in context. Record a short example, the encountered form, meaning, language direction, source ID and timestamp when available. Follow the language's inbox conventions. Check possible duplicates within the target language and sense. Preserve additional sources. Keep full transcripts private.

Run `vocabulary-collector archive inspect` and `vocabulary-collector archive export --dry-run` to compare proposed inventory files. The collector stages data outside the archive. Review any proposed archive edits separately. Record the input snapshot, decisions, reports and revision in a private copy of the [run template](templates/RUNS.md).

## Practice integration

Keep Reverso on its direct Anki path. Verify the adapted add-on with a small list, an isolated Anki profile and a backed-up collection. Check language direction, duplicates, repeat imports and preservation of source data. Record the list and destination deck per language.

Manage data exports an Anki TSV. See [field mapping](INSTANCE.md). Keep a separate note type for each archive and translation direction. Test edits and overlap with Reverso without losing schedules. Keep practice history in the chosen application.
