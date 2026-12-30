> Earlier workflow. For a new vocabulary app, follow [the current setup](INSTANCE.md).

# Data locations and recovery

Paths are relative to the selected profile’s private data_dir. Verify actual paths before recovery. Existing data in the collector default directory stays there until explicitly migrated. Record any custom export and subtitle locations in the private local profile.

| Data | Authoritative location | Recovery priority |
|---|---|---|
| Likes as retrieved | `youtube/snapshots/likes-<time>.json` | Back up snapshots to retain historical likes |
| Video history | `youtube/metadata/inventory.json` | Preserve alongside snapshots |
| Manual classifications and exclusions | `youtube/state/overrides.json` | Back up before any rebuild |
| Caption status and files | `youtube/state/subtitles.json` and `youtube/subtitles/` | Keep private. Remote tracks may disappear |
| Reports and proposed archive changes | `youtube/reports/` and `exports/archive-<language>/` | Rebuild reports. Preserve unreviewed changes |
| Approved vocabulary and pending entries | Private archive, `SUMMARY.md` and `TO_BE_ADDED.md` | Keep Git history and an independent backup |
| Reverso lists and history | Reverso account | Direct import coverage unverified. No custom export planned |
| Imported notes, media and scheduling | Local Anki profile | Back up collection with scheduling and media before bulk imports |

Keep credentials in the owning application's protected settings. Never commit secrets, raw likes, full transcripts, Anki collections or personal exports here. Record private artifact references and backup dates in a private copy of the [run template](templates/RUNS.md). Verify restores in an isolated folder or profile.

The published Ukrainian route contains a snapshot of 504 approved vocabulary entries. Original archive filenames are omitted. Review events for the built-in deck are merged into D1 only after owner sign-in. The multilingual demo uses separate local state. See [sync and recovery](cloudflare/README.md).
