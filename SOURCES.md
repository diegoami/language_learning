# Practice from sources

Open [Ukrainian practice](https://diegoami.github.io/language_learning/uk/) and choose **Sources**. New words are shuffled on each load. Previously studied cards that are due take priority. Switching modes retains the current word.

## Reverso

Use a local file from your existing workflow. Choose vocabulary file accepts CSV, TSV, text notes exported by Anki and arrays of JSON objects. Map the word, meaning and optional example. Check the first row setting. If the file contains language codes, map those columns too. Matching reversed pairs are flipped. Otherwise select only entries in the intended language direction.

```csv
word,meaning,example
човен,boat,Це мій човен.
```

Preview the entries, deselect anything unwanted and add the selection. Exact word and meaning duplicates are skipped after trimming, Unicode normalization and case folding. New meanings remain separate. Practice Reverso filters to those additions. There is no login to Reverso or change to the original collection.

## YouTube

The Ukrainian collection starts with 84 words from two archived videos. These references do not establish current likes. Select Practice alongside a video, or watch it via its title.

1. Choose a verified channel profile with [youtube3](https://github.com/diegoami/youtube3). Run `youtube3 likes export --profile PROFILE --out liked.json` in a private folder. Alternatively use [the collector](WORKFLOWS.md) and its inventory.json or curated videos.json.
2. Choose video list, select the desired videos and add them. Avoid unrelated courses. Re-importing updates metadata by video ID and preserves existing words.
3. Choose Subtitles on a video. Open a matching local SRT or WebVTT file. Search the cues, choose the example, enter the dictionary form, meaning and optional encountered form. Only the selected example and start time are saved. Watch source on the answer opens the video at that time.

Imports stay in the current browser and language. Use Manage data → Save backup to move additions and selected video metadata. Restoring replaces local state. Keep backups private. Cloud sync covers reviews of built-in cards only.
