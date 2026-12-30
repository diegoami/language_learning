> Earlier workflow. For a new vocabulary app, follow [the current setup](INSTANCE.md).

# Design decisions

- Share workflows across languages. Use separate working directories per account and language pair because video classifications, exclusions and processing status depend on the target.
- Keep approved vocabulary in data-only archives. Move legacy automation into the collector after testing for equivalent behavior.
- Keep raw snapshots, captions, private profiles and learning records outside this repository. Publish only examples and blank templates.
- Use existing Reverso vocabulary files with field mapping. Development of a custom Reverso exporter is on hold.
- Wayword provides browser practice. Anki is the first external practice integration. SuperMemo remains an option.
