> Earlier workflow. For a new vocabulary app, follow [the current setup](INSTANCE.md).

# Add words from a computer and practice on a phone

Use Node.js 22 or newer in a local checkout of [language_learning](https://github.com/diegoami/language_learning). No npm install is needed. The commands below work in Bash and Zsh.

```bash
practice() { node tools/practice.cjs "$@"; }
practice login
practice sync
```

Open the URL printed by login, confirm your own request, sign in with GitHub and paste the short-lived code into the same terminal. Do this yourself outside agent chat. The 30-day session lives in ~/.config/wayword/uk-session. Run `practice logout` to revoke it. The CLI connects to the Ukrainian app owner's Worker. Other instances need their own endpoint, app URL, scope and deck.

The private working file defaults to ~/.local/share/wayword/uk-en/practice.json. To keep it in your private data repository, set the following **before** the first sync and use it in each shell. Adjust the checkout path to match your computer.

```bash
export WAYWORD_DIR="$HOME/src/ukrainian-vocabulary/practice"
```

This stores a separate data file with approved cards, pending excerpts and decisions. The tool leaves SUMMARY.md and Git history untouched. Keep this directory private. Use one writer at a time.

## Reverso

```bash
practice reverso ~/Downloads/reverso.txt
# Or on macOS, directly from the clipboard
pbpaste | practice reverso -
practice list
practice examples
```

Copy the list in Ukrainian → English order with blank lines separating entries. Original examples and domains are retained. The importer skips matching word and meaning pairs, including the shipped deck, and keeps distinct senses. Missing meanings go to review. Add context before the first sync with `practice example CARD_ID "Я бачу човен." "I see a boat."` using a matching ID from examples. Alternatively ask the practice-import skill to supply missing examples. Plain shell imports do not invent sentences.

## YouTube

Use [the collector workflow](WORKFLOWS.md) with your youtube3 profile to obtain a selected subtitle file. Use the actual video ID or URL and a local SRT, WebVTT, JSON3 or pasted transcript file.

```bash
practice youtube ~/Downloads/subtitles.uk.vtt VIDEO_ID
practice review
practice status
practice sync
```

In review, type a meaning, optionally followed by a vertical bar and the headword, for example `bee | бджілка`. Enter defers, a minus sign skips, and `:q` stops. Each decision persists immediately. Use `review --all` for common or already known forms. To work through an agent, use `list`, then `add NUMBER "meaning" "headword"` or `skip NUMBER`. Candidate numbers persist across runs. Repeated forms are grouped within each video and keep the first context. Selection is always manual.

## Phone and agents

Open [Ukrainian practice](https://diegoami.github.io/language_learning/uk/) and sign in with the same account. Choose **Sync now**. The app handles review history. The command merges approved cards only. Raw files and the queue stay local. Run sync after each batch. Cloud cards are immutable. If the same pair already exists in D1 the existing cloud card wins.

From Codex, Claude Code or OpenCode in this checkout, ask “Use practice-import on my Reverso file and this video. Show me ten YouTube candidates at a time.” If discovery is disabled, point the agent to [.agents/skills/practice-import/SKILL.md](.agents/skills/practice-import/SKILL.md). The skill uses your current session to suggest meanings and examples. Share only material you want that agent to process.
