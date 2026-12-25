# Language Learning

A guide to the tools, data and routines used across languages. Start with a language below, then follow the [shared workflows](WORKFLOWS.md). Use the [data map](DATA.md) to find or recover an artifact.

| Target | Translation | Archive | Collector setup | Status |
|---|---|---|---|---|
| [Ukrainian](languages/uk/README.md) | English | Private Markdown archive | [uk-en](profiles/uk-en.toml) | Demo available |
| Swedish | English | Example only | [sv-en](profiles/sv-en.toml) | Demo available |
| Japanese | English | Example only | [ja-en](profiles/ja-en.toml) | Demo available |

## How the parts fit

```mermaid
flowchart TD
    Y[YouTube likes] --> T[youtube3]
    T --> S[Private account snapshot]
    S --> U[Collector with uk-en settings]
    S --> E[Collector with sv-en example settings]
    U --> W[Ukrainian inventory and captions]
    E --> X[Swedish inventory and captions]
    W -->|human review| A[Ukrainian archive]
    X -->|human review| B[Swedish archive]
    A --> H[Wayword]
    H -. TSV .-> K[Anki]
    B --> H
    R[Reverso lists and history] --> P[Adapted Anki add-on]
    P -->|verify per language| K
```

A single account export can feed several languages. Each language pair has independent working files and review decisions. Each target language has one curated archive by default. Keep translation direction explicit when a target has multiple translation languages.

## Where to make changes

| Component | Responsibility |
|---|---|
| [youtube3](https://github.com/diegoami/youtube3) and [youtube3-ui](https://github.com/diegoami/youtube3-ui) | Account profiles, likes and subtitle retrieval |
| [vocabulary_collector](https://github.com/diegoami/vocabulary_collector) | Inventory, classification, source comparison and staged proposals |
| [Srt2html](https://diegoami.github.io/Srt2html/) | Optional subtitle reader |
| Language archive | Approved vocabulary, examples, provenance and inbox |
| Adapted Reverso add-on ([upstream](https://github.com/wikidattica/reversoanki)) | Direct import into [Anki](https://apps.ankiweb.net/). Record the fork and tested version per installation |
| This repository | Shared decisions, workflows, language guides and blank templates |

## Add a language

1. Copy [the language template](languages/_template/README.md) into `languages/<code>/`. Register it above.
2. Choose a private archive folder or repository. Record the format, existing history and any language-specific editorial rules.
3. Copy a TOML example outside Git for each target and translation pair. Set a distinct working directory and check the profile using [the setup steps](WORKFLOWS.md).
4. Try an offline inventory and inspect language detection before collecting live. Keep [run logs](templates/RUNS.md), backup locations and actual profiles outside this public repository.

See the [roadmap](ROADMAP.md) and [decisions](DECISIONS.md) before changing any shared convention.

## Practice state

The framework demo keeps reviews local. The Ukrainian route publishes approved vocabulary separately and offers [optional GitHub sign-in](cloudflare/README.md). The Worker checks ownership before reading or writing review events in D1. The source archive, private working files and browser additions remain separate.
