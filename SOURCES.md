> Earlier workflow. For a new vocabulary app, follow [the current setup](INSTANCE.md).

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

Sign in with the owner's GitHub account on both devices to sync approved words, examples, source links and reviews. Use Manage data → Save backup to move additions and selected video metadata. Restoring replaces local state. Keep backups private. Raw transcripts, files and the video inventory stay local.

### Ukrainian Reverso list

Choose **Paste Reverso list** and **Review list**, or load a UTF-8 .txt file. Separate records with a blank line. The first line is the term, followed by its English meaning (commas stay together) and optional Ukrainian context. A separate domain such as youtube.com belongs to the preceding record. A domain alone cannot identify a video.

Check the editable preview before continuing. Missing meanings stay blank for correction. Only completed rows move on to selection. Keep the original file for skipped records.

### Find vocabulary in a transcript

In Sources → YouTube, choose **Paste transcript**. Copy text from YouTube’s transcript panel. Include timestamps and the video URL if you want links to specific moments. Alternatively, open Subtitles for a listed video and choose **Find words in subtitles**.

1. Choose **Find words**. The list includes words seen once and ranks repeated forms first. It groups capitalization and apostrophe variants while keeping inflections separate. In Ukrainian it looks for Cyrillic words and hides a short list of common words. Use the checkbox to include those and forms already in your deck.
2. Select words and choose **Review selected**. Edit each dictionary form or expand it into a phrase and enter the meaning. The original form stays available for gap practice. Each example uses the first occurrence and up to 110 characters on either side within the line.
3. Choose **Add to practice**. Only complete, distinct pairs are added. The full transcript and unfinished selections are discarded when you leave the page. Back up your local additions before changing devices.
