"use strict";

// The standard Reverso Anki model exports tab-separated fields. Anki quotes
// fields containing line breaks and doubles literal quote characters.
function noteRows(text, separator) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) quoted = !quoted;
    else if (!quoted && (c === separator || c === "\n")) {
      row.push(field);
      field = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("Unclosed quotation in the notes file.");
  if (field || row.length) rows.push([...row, field]);
  return rows;
}

const wordKey = (s) =>
  s
    .trim()
    .normalize()
    .toLowerCase()
    .replace(/[ʼ’]/g, "'")
    .replace(/\u0301/g, "")
    .replace(/\s+/g, " ");
// A deterministic block format works even when both languages use Latin letters.
function mixedRecords(input, parseMarked, language) {
  const text = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim();
  const first = text.split("\n", 1)[0];
  const sep = first.includes("\t")
    ? "\t"
    : /^(word|term|source|original)[,;]/i.test(first)
      ? first.match(/[,;]/)[0]
      : null;
  if (sep) {
    const rows = noteRows(text, sep);
    if (/^(word|term|source|original)$/i.test(rows[0]?.[0])) rows.shift();
    return rows
      .map(([word, meaning = "", example = ""]) => ({
        word: word.trim(),
        meaning: meaning.trim(),
        example: example.trim(),
      }))
      .filter((c) => /\p{L}/u.test(c.word));
  }
  const result = [];
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block
      .split("\n")
      .map((x) => x.trim())
      .filter(
        (x) =>
          x &&
          !/^(?:\[…\]|\[\.\.\.\]|(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?)$/i.test(
            x,
          ),
      );
    if (lines.slice(-2).join("/") === language + "/en") lines.splice(-2);
    if (!lines.length) continue;
    if (lines.every((l) => l.includes("**"))) {
      result.push(...parseMarked(lines.join("\n")));
      continue;
    }
    if (lines.every((l) => /\s+[—–-]\s+/.test(l))) {
      for (const line of lines) {
        const [, word, meaning] = line.match(/^(.+?)\s+[—–-]\s+(.+)$/);
        result.push({ word, meaning, example: "" });
      }
      continue;
    }
    const word = lines.shift();
    if (!/\p{L}/u.test(word)) continue;
    const meaning =
      lines.length &&
      /[a-z]/i.test(lines[0]) &&
      !/[\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
        lines[0],
      )
        ? lines.shift()
        : "";
    result.push({ word, meaning, example: lines.join(" ") });
  }
  return result;
}
if (typeof module !== "undefined") module.exports = { mixedRecords, wordKey };
