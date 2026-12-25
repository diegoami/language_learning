# Design decisions

- Share workflows across languages. Use separate working directories per account and language pair because video classifications, exclusions and processing status depend on the target.
- Keep approved vocabulary in data-only archives. Move legacy automation into the collector after testing for equivalent behavior.
- Keep raw snapshots, captions, private profiles and learning records outside this repository. Publish only examples and blank templates.
- Use the Reverso Anki add-on route. Development of a custom Reverso exporter is on hold.
- Anki is the first practice integration target. SuperMemo and a web trainer remain options. Keep scheduling data in the practice application.
