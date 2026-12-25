const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { execFileSync } = require("node:child_process");
const { sync } = require("./practice.cjs");
test("import, repeat, resume and send approved cards only", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wayword-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const run = (input, ...args) =>
    execFileSync(
      process.execPath,
      [path.join(__dirname, "practice.cjs"), ...args],
      { env: { ...process.env, WAYWORD_DIR: dir }, input, encoding: "utf8" },
    );
  const data = () =>
    JSON.parse(fs.readFileSync(path.join(dir, "practice.json")));
  const paste = "сонечко\nsunshine\nСяє сонечко.\n\nyoutube.com\n\nквіточка";
  for (let i = 0; i < 2; i++) run(paste, "reverso", "-");
  assert.equal(data().cards.length, 1);
  assert.equal(data().queue.length, 1);
  assert.equal(data().cards[0].example, "Сяє сонечко.");
  run("", "add", "1", "flower");
  for (let i = 0; i < 2; i++)
    run("0:23\nБджілкою і бджілкою", "youtube", "-", "testAB12345");
  assert.equal(data().cards.length, 2);
  assert.equal(data().queue.length, 3);
  assert.match(run("", "list"), /бджілкою × 2/);
  run("", "add", "2", "bee", "бджілка");
  run("", "skip", "3");
  assert.equal(run("", "list", "--all"), "");
  const db = data();
  assert.equal(db.cards[2].seconds, 23);
  assert.equal(db.cards[2].target, "Бджілкою");
  const server = new Map();
  t.mock.method(globalThis, "fetch", async (url, req) => {
    const { cards, cardCursor, events } = JSON.parse(req.body);
    assert.deepEqual(events, []);
    for (const c of cards) server.set(c.id, { ...c, cardSeq: server.size + 1 });
    return Response.json({
      cards: [...server.values()].filter((c) => c.cardSeq > cardCursor),
    });
  });
  await sync(db, "fake");
  await sync(db, "fake");
  assert.equal(server.size, 3);
  assert.equal(db.cards.length, 3);
});
