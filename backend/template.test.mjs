import test from "node:test";
import assert from "node:assert/strict";
import { localEnv } from "./local.mjs";
import { inbox, authorizedWorkflow } from "./inbox.mjs";
import { extract, processJob } from "./process.mjs";
import { deck, scope } from "./profile.mjs";
import { readFileSync } from "node:fs";

test("Only a matching private repository workflow on main is accepted", () => {
  const env = { REPOSITORY: "example/study", REPOSITORY_ID: "123" };
  const claim = {
    repository: env.REPOSITORY,
    repository_id: "123",
    repository_visibility: "private",
    ref: "refs/heads/main",
    event_name: "schedule",
    workflow_ref: "example/study/.github/workflows/process.yml@refs/heads/main",
  };
  assert.equal(authorizedWorkflow(claim, env), true);
  for (const key of Object.keys(claim))
    assert.equal(authorizedWorkflow({ ...claim, [key]: "wrong" }, env), false);
  assert.equal(authorizedWorkflow(claim, {}), false);
});
test("All supported scripts preserve target text and ignore repeated terms", () => {
  for (const word of ["nyckel", "ключ", "鍵", "chave", "हवा"]) {
    const [c] = extract(
      { kind: "sentences", input: "a **" + word + "**." },
      [],
    );
    assert.equal(c.example.slice(c.offset, c.offset + word.length), word);
    assert.equal(
      extract({ kind: "words", input: word + "\n" + word }, []).length,
      1,
    );
    assert.equal(extract({ kind: "words", input: word }, [word]).length, 0);
    assert.equal(
      extract(
        { kind: "unstructured", input: word + "\nkey\n" + word + "!" },
        [],
      )[0].meaning,
      "key",
    );
  }
});
test("Manual import, approval, rejection, retries and direct learning share one scoped library", async () => {
  const env = localEnv();
  const send =
    (runner) =>
    async (action, body = {}) =>
      inbox(env, { ...body, action }, runner, (status, data) => ({
        status,
        ...data,
      }));
  const human = send(false),
    bot = send(true);
  const list = async (status) => (await human("list", { status })).items;
  async function run(kind, input, ask = null) {
    const { id } = await human("submit", { kind, input, label: "fixture" });
    const { job, known } = await bot("claim");
    await processJob(job, known, bot, ask);
    await bot("finish", { id, lease: job.lease });
  }
  await run("unstructured", "nyckel\nkey\nVar är min nyckel?\n\nblå — blue");
  const items = await list("pending");
  assert.equal(items.length, 2);
  const key = items.find((c) => c.word === "nyckel");
  assert.equal((await human("accept", key)).status, 200);
  assert.equal((await human("accept", key)).status, 409);
  await human("reject", { term: "blå" });
  await run("words", "Nyckel\nblå\nsommar");
  assert.deepEqual(
    (await list("pending")).map((c) => c.word),
    ["sommar"],
  );
  await run("sentences", "これは**鍵**です。", async () => [
    { index: 0, meaning: "key" },
  ]);
  assert.equal((await list("accepted")).length, 2);
  assert.equal(
    env.DB.prepare("SELECT count(*) AS n FROM vocabulary WHERE scope=?")
      .bind(scope)
      .first("n"),
    2,
  );
  assert.equal(scope, ["wayword-v1", "study", deck.language, "en"].join("/"));
});
test("Static demo is synthetic and has no sync client", () => {
  const read = (name) =>
    readFileSync(new URL("../docs/practice/" + name, import.meta.url), "utf8");
  assert.doesNotMatch(read("index.html"), /sync\.js|inbox\.js|>Sources</);
  const data = JSON.parse(
    read("deck.js").slice("const DATA = ".length).trim().slice(0, -1),
  );
  assert.equal(data.staticDemo, true);
  assert.deepEqual(
    data.decks.map((x) => x.language),
    ["uk", "sv", "ja"],
  );
  assert.equal(data.decks.flatMap((x) => x.cards).length, 36);
});
