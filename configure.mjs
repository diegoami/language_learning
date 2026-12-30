// Only write a local Wrangler config. No secrets or remote changes.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { deck } from "./backend/profile.mjs";
const [repo, worker, databaseId] = process.argv.slice(2);
if (
  !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
  !worker ||
  !/^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(worker) ||
  !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(databaseId)
)
  throw Error("Usage: npm run configure -- OWNER/REPO WORKER-NAME D1-UUID");
const api = (path) =>
  JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));
const repository = api("repos/" + repo),
  user = api("user");
if (
  !repository.private ||
  repository.default_branch !== "main" ||
  !repository.permissions?.push
)
  throw Error(
    "Use a writable private repository with main as its default branch.",
  );
const config = {
  name: worker,
  main: "dist/worker.mjs",
  compatibility_date: "2025-12-01",
  workers_dev: true,
  vars: {
    GITHUB_USER_ID: String(user.id),
    REPOSITORY: repository.full_name,
    REPOSITORY_ID: String(repository.id),
    APP_PATH: "/study/",
    STUDY_LANGUAGE: deck.language,
  },
  ...(process.argv.includes("--ai") ? { ai: { binding: "AI" } } : {}),
  d1_databases: [
    { binding: "DB", database_name: worker, database_id: databaseId },
  ],
};
writeFileSync("wrangler.json", JSON.stringify(config, null, 2) + "\n");
console.log(
  "Prepared",
  worker,
  "for",
  repository.full_name,
  "and GitHub user",
  user.login,
  "(" + deck.name + ").",
);
