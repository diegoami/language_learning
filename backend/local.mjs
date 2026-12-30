import { deck } from "./profile.mjs";
import { configuration } from "./provider.mjs";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { processJob } from "./process.mjs";
import { inbox } from "./inbox.mjs";
export function localEnv(file = ":memory:") {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  if (
    !db
      .prepare("PRAGMA table_info(intake)")
      .all()
      .some((x) => x.name === "cutoff")
  )
    db.exec(
      "ALTER TABLE intake ADD COLUMN cutoff INTEGER NOT NULL DEFAULT 1000",
    );
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...params) {
          return {
            first(k) {
              const row = stmt.get(...params);
              return k ? row?.[k] : row;
            },
            run() {
              return stmt.run(...params);
            },
            all() {
              return { results: stmt.all(...params) };
            },
            execute() {
              if (stmt.columns().length) return this.all();
              return { meta: this.run() };
            },
          };
        },
      };
    },
    batch(ops) {
      db.exec("BEGIN");
      try {
        const results = ops.map((op) => op.execute());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return {
    DB,
    ORIGIN: "http://127.0.0.1:8789",
    GITHUB_USER_ID: "local",
  };
}
async function start() {
  const { default: worker } = await import("../dist/worker.mjs");
  mkdirSync(".local", { recursive: true, mode: 0o700 });
  const env = localEnv(".local/" + deck.language + ".sqlite");
  const token = randomBytes(32).toString("hex");
  env.DB.prepare("INSERT INTO sessions VALUES(?,?,unixepoch()+86400)")
    .bind(createHash("sha256").update(token).digest("hex"), "local")
    .run();
  const send = (action, body) =>
    inbox(env, { ...body, action }, true, (status, data) => {
      if (status !== 200) throw Error();
      return data;
    });
  let busy = false;
  async function poll() {
    if (busy) return;
    busy = true;
    try {
      const { job, known } = await send("claim");
      if (!job) return;
      const { id, lease } = job;
      try {
        const ask =
          configuration().provider === "cloudflare" ? null : undefined;
        const note = await processJob(job, known, send, ask);
        await send("finish", { id, lease, note });
      } catch {
        await send("finish", {
          id,
          lease,
          failed: true,
          note: "Unable to process. Try pasting the text.",
        });
      }
    } finally {
      busy = false;
    }
  }
  createServer(async (req, res) => {
    try {
      if (
        req.headers.host !== "127.0.0.1:8789" ||
        (req.headers.origin && req.headers.origin !== env.ORIGIN)
      ) {
        res.writeHead(403).end();
        return;
      }
      if (req.url === "/") {
        res.writeHead(302, { Location: "/study/" }).end();
        return;
      }
      if (
        !req.url.startsWith("/study/") &&
        !["/reviews", "/inbox"].includes(req.url)
      ) {
        res.writeHead(404).end();
        return;
      }
      const chunks = [];
      for await (const part of req) chunks.push(part);
      const headers = new Headers(req.headers);
      if (req.method === "GET") headers.set("Cookie", "__Host-study=" + token);
      const r = await worker.fetch(
        new Request(env.ORIGIN + req.url, {
          method: req.method,
          headers,
          body: chunks.length ? Buffer.concat(chunks) : undefined,
        }),
        env,
      );
      const out = Object.fromEntries(r.headers);
      let body = await r.text();
      if (req.url === "/study/sync.js") {
        body =
          'localStorage.setItem("wayword-token/"+location.origin+"/reviews","' +
          token +
          '");\n' +
          body;
        out["cache-control"] = "no-store";
      }
      out["cross-origin-resource-policy"] = "same-origin";
      res.writeHead(r.status, out).end(body);
    } catch {
      res.writeHead(500).end();
    }
  }).listen(8789, "127.0.0.1", () => console.log(env.ORIGIN + "/study/"));
  setInterval(poll, 1500);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await start();
