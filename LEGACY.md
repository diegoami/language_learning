# Earlier versions

Existing links and command-line users can still use the original Pages and CLI files. The [current setup](INSTANCE.md) uses the application in `web/` and `backend/`. No older collector, course, API connector or sync Worker is needed.

- [Earlier static demo](https://diegoami.github.io/language_learning/) and [public Ukrainian route](https://diegoami.github.io/language_learning/uk/) use the original Pages assets. The existing public collection in `docs/uk/` is separate from the synthetic [new demo](https://diegoami.github.io/language_learning/practice/).
- [Original CLI instructions](LOCAL-PRACTICE.md), [older source connectors](SOURCES.md), `tools/`, `profiles/` and `cloudflare/` describe the previous architecture. The original CLI is specific to the earlier Ukrainian service. Do not use it to configure a new copy.
- [Previous setup and archive conversion](https://github.com/diegoami/language_learning/blob/4245c25/INSTANCE.md) and [previous workflow](https://github.com/diegoami/language_learning/blob/4245c25/WORKFLOWS.md) are preserved in Git history.

The new Worker and the default local app do not contact that older service. New instances start with an independent library and progress scope. Keep original backups if you are evaluating a migration.
