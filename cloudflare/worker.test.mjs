// Run with Node 24+. Fake the provider and use in-memory SQLite.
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
  async function login() {
    const start = await call("/login?challenge=" + challenge);
    const query = new URL(start.headers.get("Location")).searchParams;
    assert.equal(query.get("code_challenge_method"), "S256");
    const Cookie = start.headers.get("set-cookie").split(";")[0];
    const finish = await call(
      "/callback?code=demo&state=" + query.get("state"),
      undefined,
      { Cookie },
    );
    return new URL(finish.headers.get("Location")).hash;
  }
  assert.equal(await login(), "#denied");
  identity = 101;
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
  assert.equal((await call("/logout", {}, auth)).status, 200);
  assert.equal((await call("/reviews", body, auth)).status, 401);
  db.close();
});
