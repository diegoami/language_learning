import { deck, examples } from "./backend/profile.mjs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { readFileSync, readdirSync } from "node:fs";
const files = Object.fromEntries(
  readdirSync("web").map((name) => [name, readFileSync("web/" + name, "utf8")]),
);
const scheduler = await build({
  entryPoints: ["backend/scheduler.mjs"],
  bundle: true,
  format: "iife",
  globalName: "StudyFSRS",
  write: false,
  minify: true,
  platform: "browser",
  target: "es2022",
  banner: {
    js: ["ts-fsrs", "@open-spaced-repetition/srs-kit"]
      .map(
        (pkg) =>
          "/*! " +
          readFileSync("node_modules/" + pkg + "/LICENSE", "utf8") +
          " */",
      )
      .join("\n"),
  },
});
files["scheduler.js"] = scheduler.outputFiles[0].text;
if (process.argv.includes("--demo")) {
  const out = "docs/practice/";
  mkdirSync(out, { recursive: true });
  // Always use the synthetic fixture. Never publish instance settings or private inputs.
  const data = JSON.parse(readFileSync("data/demo.json", "utf8"));
  data.staticDemo = true;
  const html = files["index.html"]
    .replace(/    <section hidden id="sync">[^]*?<\/section>/, "")
    .replace(
      "<main>",
      '<main><p class="demo-note">Demo · Saved in this browser only. <a href="https://github.com/diegoami/language_learning">Set up imports and sync ↗</a></p>',
    )
    .replace(/<button>Sources<[^]*?<\/nav>/, "</nav>")
    .replace(
      /  <script src="(?:sync|marked|inbox|sources)\.js"><\/script>\n/g,
      "",
    );
  writeFileSync(out + "index.html", html);
  writeFileSync(
    out + "deck.js",
    "const DATA = " + JSON.stringify(data, null, 2) + ";\n",
  );
  writeFileSync(out + "app.js", "let queueTimer;\n" + files["app.js"]);
  for (const name of ["scheduler.js", "style.css"])
    writeFileSync(out + name, files[name]);
} else {
  const vars = existsSync("wrangler.json")
    ? JSON.parse(readFileSync("wrangler.json", "utf8")).vars
    : null;
  if (vars && vars.STUDY_LANGUAGE !== deck.language)
    throw Error("Configure a separate Worker and database for this language.");
  files["deck.js"] =
    "const DATA = " +
    JSON.stringify({
      instance: "study",
      decks: [deck],
      examples,
      repository: vars?.REPOSITORY,
    }) +
    ";";
  await build({
    entryPoints: ["backend/worker.mjs"],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    outfile: "dist/worker.mjs",
    define: { WEB_FILES: JSON.stringify(files) },
  });
}
