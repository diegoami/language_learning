# A daily learning workflow

Use [the full app](INSTANCE.md) for imports. The [public demo](https://diegoami.github.io/language_learning/practice/) lets you practise with example cards without an account.

## Collect on a computer

Choose **Sources** and one of three formats. Preview the targets and give the batch a title you can recognize later. Queueing saves the pasted text. Local processing checks the queue every few seconds. Hosted processing runs through GitHub Actions, hourly or on demand.

### Import words

Use one word or short phrase per line. A complete translation sends it directly into practice. If no model is configured or a meaning is missing, open **Inbox**, enter a meaning and an example and choose **Add to practice**.

```text
nyckel
i morgon
skynda sig
```

### Import sentences

Copy any sentence you have permission to use, including a line from a transcript. Put two asterisks on both sides of the word or phrase to learn. Keep one sentence per line. Each distinct marked target becomes a card with that original context. These are independent examples for three different study languages.

| Language | Input | Target |
|---|---|---|
| Swedish | `Jag hittar inte min **nyckel**.` | nyckel |
| Japanese | `これは私の**鍵**です。` | 鍵 |
| Ukrainian | `Я загубив **ключ** від квартири.` | ключ |

There is no need to connect a video account. Paste the relevant lines from your transcript. Only mark words you want to study. A translation can send these cards directly into practice.

### Import unstructured

Paste blocks from Reverso or your notes. A block starts with the expression, followed by its English meaning and optionally the original sentence. Use a blank line between blocks. For languages sharing the Latin alphabet, include the English line to avoid confusing it with the sentence.

```text
nyckel
key
Min nyckel ligger på bordet.

snart
soon
Vi ses snart.
```

You can also use one `word — meaning` pair per line, marked sentences, TSV columns in the order word, meaning, example, or a CSV file with a `word,meaning,example` header. Use the Words tab for an unmarked list of terms. The importer accepts pasted material and files. It does not sign in to Reverso or retrieve a history.

## Review on either device

Mixed entries always wait in **Inbox → Proposed**. Check both sense and sentence. Edit either field in place. If a concrete correction is suggested, **Use suggestion** fills the editor and can be undone before approval.

| Decision | Result |
|---|---|
| Add to practice | Saves a card and makes it available on synced devices. |
| Already know | Remembers the word and skips it on later imports. |
| Reject | Hides the proposal and remembers the rejection across sources. |
| Leave it in Proposed | Keeps it for a later session. |
| Restore to inbox | Reopens an existing rejection or known word. |
| Archive from practice | Hides an accepted card and preserves its reviews. |

The importer ignores case, common apostrophe variants, stress marks and extra spaces when comparing words. A spelling neighbor can be a different word. The app does not automatically merge different inflections. For another example of a word already saved, check **Library** before trying to add it again.

With a model configured, use **Queue** to retry missing fields, review existing meanings and examples, or ask for an explanation of remaining uncertain entries. Rechecks update proposals in place. The model may suggest the wrong sense. Compare with your source before accepting.

## Practise on a phone

Sign in at your Worker URL, wait for **Synced**, and open **Practice**. Flashcards test recognition, Reverse tests production, Fill the gap hides the marked form and Listening uses browser speech. Install a matching voice if playback fails. Speech can use a network service depending on the device.

Rate recall after revealing the answer. Default first intervals at 90% retention are **Again** (1 day), **Hard** (2 days), **Good** (3 days) and **Easy** (8 days). Later intervals adapt. Each mode has a separate schedule. The same word can appear in another mode that day.

There is no daily limit on new cards or due reviews. Never-reviewed words come first in random order. When both queues have cards, select **Review due first** for scheduled reviews in due-date order or **New words first** to switch back. **Review one more** intentionally allows extra practice.

After a session, wait for **Synced** before switching devices. An already open page keeps ratings locally through a connection loss and uploads them on reconnect. A fresh page load requires a connection. Use **Manage data** for backup or Anki TSV export. This app does not sync scheduling with AnkiWeb.
