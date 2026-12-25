// Run with node --test tools/test_sources.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const api = { URL };
vm.runInNewContext(fs.readFileSync(__dirname + "/../docs/sources.js", "utf8"), api);

test("transcripts retain rare forms and first timestamps", () => {
  const cues = api.transcriptLines("0:07\nМ’ята і мед\n[1:02:03] м'ята цвіте");
  const rows = api.candidates(cues, [{word:"мед"}], "uk");
  assert.equal(rows.length, 4);
  assert.equal(rows[0].target, "М’ята");
  assert.equal(rows[0].count, 2);
  assert.equal(rows[0].seconds, 7);
  assert.equal(rows.find(w=>w.word==="і").reason, "common");
  assert.equal(rows.find(w=>w.word==="мед").reason, "in deck");
  assert.equal(rows.find(w=>w.word==="цвіте").seconds, 3723);
  assert.equal(api.transcriptId("https://youtu.be/testAB12345?t=7"), "testAB12345");
  assert.throws(()=>api.transcriptId("https://example.org/watch?v=testAB12345"));
});

test("copied Reverso domains are metadata and missing translations stay empty", () => {
  const rows = api.pluginRecords("місяць\nmoon, month\n\nроса\nРоса на траві.\n\n[…]\nyoutube.com");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].meaning, "moon, month");
  assert.equal(rows[1].meaning, "");
  assert.equal(rows[1].origin, "youtube.com");
});
