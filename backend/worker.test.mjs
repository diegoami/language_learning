import * as StudyFSRS from "./scheduler.mjs";
// Run with Node 24+. Fake the provider and use in-memory SQLite.
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker from "./worker.mjs";

test("Only the owner can sync, retried events are idempotent and logout invalidates access", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const env = {
    ORIGIN: "https://example.org",
    APP_PATH: "/uk/",
    GITHUB_CLIENT_ID: "test",
    GITHUB_CLIENT_SECRET: "fixture",
    GITHUB_USER_ID: "101",
    DB: {
      prepare(q) {
        return {
          all: () => db.prepare(q).all(),
          bind(...values) {
            let st = db.prepare(q);
            return {
              first: (k) => (k ? st.get(...values)?.[k] : st.get(...values)),
              run: () => st.run(...values),
              all: () => st.all(...values),
            };
          },
        };
      },
      batch(ops) {
        return ops.map((x) => ({ results: x.all() }));
      },
    },
  };
  let identity = 102;
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      url.endsWith("/user") ? { id: identity } : { access_token: "fixture" },
    ),
  );
  const call = (path, body, headers = {}) =>
    worker.fetch(
      new Request("https://worker.example.org" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Origin: env.ORIGIN,
          ...headers,
        },
        body: JSON.stringify(body),
      }),
      env,
    );
  const nonce = "a".repeat(64);
  const challenge = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)),
  ).toString("hex");
  async function login(study = false) {
    const start = await call(
      "/login?challenge=" + challenge + (study ? "&study=1" : ""),
    );
    const query = new URL(start.headers.get("Location")).searchParams;
    assert.equal(query.get("code_challenge_method"), "S256");
    const Cookie = start.headers.get("set-cookie").split(";")[0];
    const finish = await call(
      "/callback?code=demo&state=" + query.get("state"),
      undefined,
      { Cookie },
    );
    const redirect = new URL(finish.headers.get("Location"));
    assert.equal(redirect.pathname, study ? "/study/" : "/uk/");
    return redirect.hash;
  }
  assert.equal(await login(), "#denied");
  identity = 101;
  const studyTicket = (await login(true)).slice(8);
  const study = await call(
    "/exchange",
    { ticket: studyTicket, nonce, study: true },
    { Origin: "https://worker.example.org" },
  );
  assert.match(
    study.headers.get("set-cookie"),
    /^__Host-study=.*Secure; HttpOnly/,
  );
  const ticket = (await login()).slice(8);
  assert.equal(
    (await call("/exchange", { ticket, nonce: "b".repeat(64) })).status,
    401,
  );
  const { token } = await (await call("/exchange", { ticket, nonce })).json();
  assert.equal((await call("/exchange", { ticket, nonce })).status, 401);
  const auth = { Authorization: "Bearer " + token };
  const body = {
    cursor: 0,
    scope: "wayword-v1/example/uk/en",
    events: [
      {
        event: "unique-1234",
        id: "example",
        at: Date.now(),
        score: 2,
        days: 2,
      },
    ],
  };
  assert.equal((await call("/reviews", body)).status, 401);
  assert.equal(
    (
      await call("/reviews", body, {
        ...auth,
        Origin: "https://other.example.org",
      })
    ).status,
    403,
  );
  for (let i = 0; i < 2; i++) {
    const { rows } = await (await call("/reviews", body, auth)).json();
    assert.equal(rows.length, 1);
  }
  assert.equal(
    (
      await (
        await call(
          "/reviews",
          { ...body, events: [], scope: "wayword-v1/example/sv/en" },
          auth,
        )
      ).json()
    ).rows.length,
    0,
  );
  // Two independent browser states, both using the real sync client and Worker.
  async function device(added, reviews) {
    const status = {};
    const client = {
      StudyFSRS,
      document: {
        currentScript: { dataset: {} },
        querySelector: (q) => (q === "#syncStatus" ? status : {}),
        addEventListener() {},
      },
      localStorage: { getItem: () => token },
      window: { addEventListener() {} },
      navigator: { onLine: false },
      location: { hash: "" },
      URL,
      AbortSignal,
      setInterval() {},
      key: body.scope,
      state: { added, reviews },
      deck: { cards: [{ id: "example" }] },
      page: 0,
      shown: false,
      render() {},
      save() {},
      fetch: (_, req) => call("/reviews", JSON.parse(req.body), req.headers),
    };
    runInNewContext(
      readFileSync(new URL("../web/sync.js", import.meta.url), "utf8"),
      client,
    );
    await client.connectSync("https://worker.example.org/reviews");
    client.navigator.onLine = true;
    return {
      state: client.state,
      async sync() {
        await client.window.syncNow();
        assert.equal(status.textContent, "Synced");
      },
    };
  }
  const cards = Array.from({ length: 105 }, (_, i) => ({
    id: "local-" + i,
    word: "word" + i,
    meaning: "meaning",
    example: "context",
    source: i ? "Reverso" : "youtube:testAB12345",
    seconds: 42,
    target: "form",
  }));
  const old = { ...body.events[0], id: "local-0", event: "offline-1234" };
  const desktop = await device(cards, [old]);
  desktop.state.settings = { daily: 12, retention: 91, updated: Date.now() };
  await desktop.sync();
  const phone = await device([], []);
  await phone.sync();
  assert.equal(phone.state.settings.daily, 12);
  phone.state.settings = { daily: 2, retention: 90, updated: 1 };
  await phone.sync();
  assert.equal(phone.state.settings.retention, 91);
  phone.state.settings = {
    retention: 93,
    updated: desktop.state.settings.updated + 1,
  };
  await phone.sync();
  await desktop.sync();
  assert.equal(desktop.state.settings.retention, 93);
  assert.equal(phone.state.added.length, 105);
  assert.equal(phone.state.added[0].seconds, 42);
  assert.equal(phone.state.reviews.length, 2);
  phone.state.reviews.push({
    ...old,
    event: "mobile-1234",
    at: old.at + 1,
    days: 7,
  });
  await phone.sync();
  await desktop.sync();
  assert.equal(desktop.state.reviews.at(-1).due, old.at + 1 + 7 * 86400000);
  assert.equal(desktop.state.added.length, 105);
  const retry = await device(cards, [old]);
  await retry.sync();
  assert.equal(retry.state.reviews.length, 3);
  assert.equal(retry.state.added.length, 105);
  assert.equal(
    (await call("/reviews", { ...body, cardCursor: 0, cards: [{}] }, auth))
      .status,
    400,
  );
  const other = await call(
    "/reviews",
    { ...body, scope: "wayword-v1/example/ja/en", events: [], cardCursor: 0 },
    auth,
  );
  assert.equal((await other.json()).cards.length, 0);
  assert.equal((await call("/logout", {}, auth)).status, 200);
  assert.equal((await call("/reviews", body, auth)).status, 401);
  db.close();
});
