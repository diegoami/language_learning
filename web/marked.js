"use strict";
function markedSentences(input) {
  const entries = [];
  const seen = new Set();
  for (const [index, raw] of input.split(/\r\n?|\n/).entries()) {
    const line = raw.trim().replaceAll("\\*", "*");
    if (!line) continue;
    const parts = line.split("**");
    const fail = (message) => {
      throw Error("Line " + (index + 1) + " — " + message);
    };
    if (parts.length < 3 || parts.length % 2 === 0)
      fail("Mark a word or phrase with ** on both sides.");
    const example = parts.join("");
    if (example.length > 1200)
      fail("Keep each sentence under 1,201 characters.");
    let offset = 0;
    for (const [i, part] of parts.entries()) {
      if (i % 2) {
        const word = part.trim();
        if (!/\p{L}/u.test(word) || word.length > 160 || word.includes("*"))
          fail("Mark 1–160 characters of text.");
        const key = word
          .normalize()
          .toLowerCase()
          .replace(/[ʼ’]/g, "'")
          .replace(/\u0301/g, "")
          .replace(/\s+/g, " ");
        if (!seen.has(key)) {
          seen.add(key);
          entries.push({
            word,
            target: word,
            example,
            offset: offset + part.indexOf(word),
          });
        }
      }
      offset += part.length;
    }
  }
  if (!entries.length) throw Error("Paste at least one marked sentence.");
  return entries;
}
function wordList(input) {
  const lines = input
    .split(/\r\n?|\n/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!lines.length) throw Error("Paste one word or phrase per line.");
  for (const line of lines) {
    if (
      line.length > 160 ||
      !/\p{L}/u.test(line) ||
      line.includes("**") ||
      /[\t,;!?]/.test(line)
    )
      throw Error(
        "Use one word or phrase per line. For mixed notes, choose Unstructured.",
      );
  }
  return markedSentences(
    lines.map((line) => "**" + line + "**").join("\n"),
  ).map(({ word }) => ({ word, target: word, example: "" }));
}
markedSentences.words = wordList;
// A starter card may explicitly teach two headwords or append a usage note.
// Do not merge words by stem, edit distance, or incidental example text.
markedSentences.key = (s) =>
  s
    .trim()
    .normalize()
    .toLowerCase()
    .replace(/[ʼ’]/g, "'")
    .replace(/\u0301/g, "")
    .replace(/\s+/g, " ");
markedSentences.keys = (word) => [
  ...new Set(
    [
      word,
      ...word
        .split(/\s+\/\s+/)
        .map((w) => w.replace(/(?:\s+\([^()]*\))+$/, "")),
    ]
      .map(markedSentences.key)
      .filter(Boolean),
  ),
];

if (typeof module !== "undefined") module.exports = markedSentences;
