#!/usr/bin/env node
"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { randomBytes, randomUUID, createHash } = require("node:crypto");
const { createInterface } = require("node:readline/promises");
const {
  pluginRecords,
  transcriptId,
  transcriptLines,
  captions,
  candidates,
  wordKey,
} = require("../docs/sources.js");
const scope = "wayword-v1/archive-uk/uk/en";
const api = "https://wayword-sync.diego-amicabile.workers.dev";
const root =
  process.env.WAYWORD_DIR ||
  path.join(os.homedir(), ".local/share/wayword/uk-en");
const file = path.join(root, "practice.json");
const auth = path.join(os.homedir(), ".config/wayword/uk-session");
const read = (p) =>
  fs
    .readFileSync(p, "utf8")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
function write(p, value) {
  fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 });
  const tmp = p + "." + randomUUID();
  fs.writeFileSync(tmp, value, { flag: "wx", mode: 0o600 });
  fs.renameSync(tmp, p);
}
const help = `node tools/practice.cjs COMMAND
  login | logout | sync
  reverso FILE               use - for stdin
  youtube FILE VIDEO_ID_OR_URL
  list [--all]               include common and already studied forms
  review [--all]             interactive, saves each choice
  add NUMBER MEANING [HEADWORD] [EXAMPLE]
  skip NUMBER
  examples | example CARD_ID SENTENCE [TRANSLATION]
  status
Directory: ${root}`;
const clean = (s) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, " ");
const pair = (c) =>
  JSON.stringify([wordKey(c.word.trim()), wordKey(c.meaning.trim())]);
async function post(route, body, token) {
  const response = await fetch(api + route, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "Sign in again with login."
        : "Sync failed: HTTP " + response.status,
    );
  return response.json();
}
async function login() {
  const nonce = randomBytes(32).toString("hex");
  const challenge = createHash("sha256").update(nonce).digest("hex");
  console.log(
    "Open in your browser and approve your own session:\nhttps://diegoami.github.io/language_learning/uk/#cli=" +
      challenge,
  );
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const ticket = (await rl.question("One-time code: ")).trim();
    if (!/^[a-f0-9]{64}$/.test(ticket)) throw Error("Invalid code");
    const { token } = await post("/exchange", { ticket, nonce });
    if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Invalid session");
    write(auth, token);
    console.log("Connected. Run sync to merge your approved cards.");
  } finally {
    rl.close();
  }
}
async function sync(db, token) {
  // Read all remote IDs before uploading. A retry after interruption is safe.
  const remote = new Map();
  let cursor = 0;
  const exchange = async (cards) => {
    const result = await post(
      "/reviews",
      {
        scope,
        events: [],
        cursor: Number.MAX_SAFE_INTEGER,
        cardCursor: cursor,
        cards,
      },
      token,
    );
    for (const { cardSeq, ...card } of result.cards) {
      remote.set(card.id, card);
      cursor = cardSeq;
    }
    return result.cards.length;
  };
  while ((await exchange([])) === 100) {}
  const seen = new Set([...remote.values()].map(pair));
  const pending = db.cards.filter(
    (c) => !remote.has(c.id) && !seen.has(pair(c)),
  );
  for (let i = 0; i < pending.length; ) {
    const batch = [];
    let size = 0;
    while (i < pending.length && batch.length < 20) {
      const len = JSON.stringify(pending[i]).length;
      if (len > 65536) throw Error("Card too large: " + pending[i].id);
      if (size + len > 120000) break;
      size += len;
      batch.push(pending[i++]);
    }
    while ((await exchange(batch)) === 100) {}
    if (batch.some((c) => !remote.has(c.id)))
      throw Error("Missing acknowledgment. Retry sync.");
  }
  db.cards = [...remote.values()].map((c) => ({ ...c, synced: true }));
  console.log(
    pending.length + " uploaded, " + db.cards.length + " cloud cards",
  );
}
async function main([cmd, arg, b, c, d]) {
  if (!cmd || cmd === "--help") return console.log(help);
  if (cmd === "login") return login();
  if (["logout", "sync"].includes(cmd) && !fs.existsSync(auth))
    throw Error("Run login first.");
  if (cmd === "logout") {
    await post("/logout", {}, read(auth));
    fs.unlinkSync(auth);
    return;
  }
  const deck = JSON.parse(
    read(path.join(__dirname, "../docs/uk/deck.js"))
      .replace(/^const DATA = /, "")
      .replace(/;\s*$/, ""),
  ).decks[0];
  const initial = fs.existsSync(file) ? read(file) : null;
  let previous = initial;
  const db =
    initial !== null
      ? JSON.parse(initial)
      : {
          kind: "wayword-practice",
          schema_version: 1,
          scope,
          cards: [],
          queue: [],
        };
  if (
    db.kind !== "wayword-practice" ||
    db.schema_version !== 1 ||
    db.scope !== scope
  )
    throw Error("Wrong practice file");
  const save = () => {
    if ((fs.existsSync(file) ? read(file) : null) !== previous)
      throw Error("Practice file changed in another process. Run again.");
    previous = JSON.stringify(db, null, 2) + "\n";
    write(file, previous);
  };
  const all = [...deck.cards, ...db.cards];
  const seen = new Set(all.map(pair));
  const known = new Set(
    all.flatMap((c) => [c.word, c.target || ""]).map(wordKey),
  );
  const add = (card) => {
    if (!card.word.trim() || !card.meaning.trim())
      throw Error("A word and meaning are required.");
    if (seen.has(pair(card))) return false;
    seen.add(pair(card));
    known.add(wordKey(card.word));
    db.cards.push({ ...card, id: "local-" + randomUUID() });
    return true;
  };
  const keys = new Set(db.queue.map((x) => x.key));
  const push = (q) => {
    if (keys.has(q.key)) return false;
    keys.add(q.key);
    db.queue.push(q);
    return true;
  };
  const visible = (q) =>
    !q.decision &&
    (q.source === "Reverso" ||
      arg === "--all" ||
      (!q.reason && !known.has(wordKey(q.word))));
  const show = (q, i) =>
    console.log(
      clean(
        i +
          1 +
          ". " +
          q.word +
          " × " +
          q.count +
          " · " +
          q.source +
          (q.seconds === undefined ? "" : " @ " + q.seconds + "s") +
          "  " +
          q.example,
      ),
    );
  function decide(q, meaning, word, example) {
    if (!q || q.decision) throw Error("Choose a pending number from list.");
    if (meaning === null) q.decision = "skip";
    else {
      const { target, source, origin, seconds } = q;
      q.decision = add({
        word: word?.trim() || q.word,
        meaning: meaning?.trim() || "",
        example: example?.trim() || q.example,
        target,
        source,
        origin,
        seconds,
      })
        ? "added"
        : "duplicate";
    }
    save();
    console.log(q.decision);
  }
  switch (cmd) {
    case "sync":
      await sync(db, read(auth));
      save();
      break;
    case "reverso": {
      const text = read(arg === "-" ? 0 : arg);
      let added = 0,
        duplicates = 0,
        missing = 0;
      for (const card of pluginRecords(text)) {
        if (!card.meaning) {
          if (
            push({
              ...card,
              count: 1,
              key: JSON.stringify([
                "Reverso",
                wordKey(card.word),
                card.example,
              ]),
            })
          )
            missing++;
          continue;
        }
        if (add(card)) added++;
        else duplicates++;
        for (const q of db.queue)
          if (
            !q.decision &&
            q.source === "Reverso" &&
            wordKey(q.word) === wordKey(card.word)
          )
            q.decision = "resolved";
      }
      save();
      console.log({ added, duplicates, missing });
      break;
    }
    case "youtube": {
      const id = transcriptId(b || "");
      if (!id) throw Error("Supply the video ID or URL.");
      const text = read(arg === "-" ? 0 : arg);
      let lines = captions(text);
      if (!lines.length) {
        if (/\.json3?$/i.test(arg)) {
          lines = JSON.parse(text)
            .events.filter((e) => e.segs)
            .map((e) => ({
              sentence: e.segs
                .map((s) => s.utf8)
                .join("")
                .trim(),
              seconds: Math.floor(e.tStartMs / 1000),
            }));
        } else lines = transcriptLines(text);
      }
      const rows = candidates(lines, all, "uk");
      if (!rows.length) throw Error("No Ukrainian candidates found.");
      let queued = 0;
      for (const row of rows)
        if (
          push({
            ...row,
            source: "youtube:" + id,
            key: JSON.stringify([id, row.word]),
          })
        )
          queued++;
      save();
      console.log(queued + " candidates queued. Run review or list.");
      break;
    }
    case "skip":
    case "add":
      decide(db.queue[Number(arg) - 1], cmd === "skip" ? null : b, c, d);
      break;
    case "list":
    case "review": {
      const rl =
        cmd === "review"
          ? createInterface({ input: process.stdin, output: process.stdout })
          : null;
      try {
        for (const [i, q] of db.queue.entries()) {
          if (!visible(q)) continue;
          show(q, i);
          if (!rl) continue;
          const answer = (
            await rl.question(
              "Meaning | optional headword | optional sentence   [Enter defer, - skip, :q quit] ",
            )
          ).trim();
          if (answer === ":q") break;
          if (answer === "-") decide(q, null);
          else if (answer) decide(q, ...answer.split("|"));
        }
      } finally {
        rl?.close();
      }
      break;
    }
    case "examples":
      for (const card of db.cards)
        if (!card.example && !card.synced)
          console.log(clean(card.id + "  " + card.word + " — " + card.meaning));
      break;
    case "example": {
      const card = db.cards.find((x) => x.id === arg);
      if (!card || card.synced || card.example || !b?.trim())
        throw Error("Choose an unsynced card without an example.");
      card.example = b.trim();
      card.gloss = c?.trim() || "";
      card.origin = card.origin || "Practice example";
      save();
      break;
    }
    case "status":
      console.log(
        file,
        db.cards.length + " cards,",
        db.queue.filter(visible).length + " suggested,",
        db.queue.filter((q) => !q.decision).length +
          " pending including hidden",
      );
      break;
    default:
      throw Error(help);
  }
}
if (require.main === module)
  main(process.argv.slice(2)).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
module.exports = { sync };
