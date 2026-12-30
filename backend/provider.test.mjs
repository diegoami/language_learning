import test from "node:test";
import assert from "node:assert/strict";
import { configuration, createChat } from "./provider.mjs";
import { createModel } from "./process.mjs";

test("Go key selects Go, isolates credentials and groups batches per task", async (t) => {
  const cfg = configuration({
    OPENCODE_GO_API_KEY: "test-go",
    LLM_API_KEY: "test-openai",
    LLM_MODEL: "test-openai-model",
  });
  const sessions = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url,
      "https://opencode.ai/inference/go/openai/v1/chat/completions",
    );
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer test-go");
    assert.match(options.headers["User-Agent"], /Wayword/);
    assert.ok(options.headers["x-opencode-session"]);
    sessions.push(options.headers["x-opencode-session"]);
    const body = JSON.parse(options.body);
    assert.equal(body.model, "qwen3.8-flash");
    assert.equal(body.response_format.type, "json_object");
    assert.equal(JSON.parse(body.messages[1].content)[0].word, "кульбабою");
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [{ index: 0, meaning: "dandelion" }],
            }),
          },
        },
      ],
    });
  });
  const model = createModel(cfg);
  const batch = [{ word: "кульбабою", example: "" }];
  assert.equal((await model(batch))[0].meaning, "dandelion");
  await model(batch, true);
  await createModel(cfg)(batch);
  assert.equal(sessions[0], sessions[1]);
  assert.notEqual(sessions[1], sessions[2]);
});
test("without a configured provider the app stays in manual mode", () => {
  assert.equal(configuration({}).provider, "manual");
  assert.equal(configuration({ LLM_API_KEY: "openai" }).provider, "openai");
  assert.equal(
    configuration({ LLM_PROVIDER: "cloudflare", OPENCODE_GO_API_KEY: "go" })
      .provider,
    "cloudflare",
  );
  assert.throws(
    () => configuration({ LLM_PROVIDER: "opencode-go", LLM_API_KEY: "openai" }),
    /OPENCODE_GO_API_KEY/,
  );
  assert.throws(
    () => configuration({ LLM_PROVIDER: "unknown" }),
    /LLM_PROVIDER/,
  );
  assert.equal(
    configuration({
      OPENCODE_GO_API_KEY: "go",
      OPENCODE_GO_MODEL: "glm-5.3-flash",
    }).model,
    "glm-5.3-flash",
  );
});
test("Go failures do not expose response bodies or retry with another provider", async () => {
  const cfg = configuration({ OPENCODE_GO_API_KEY: "test" });
  for (const status of [401, 403, 429]) {
    const chat = createChat(
      cfg,
      async () => new Response("private", { status }),
    );
    await assert.rejects(chat([]), {
      message: "Model unavailable, HTTP " + status,
    });
  }
});
test("OpenRouter uses only the router secret and passes drafts to the selected reviewer", async (t) => {
  const cfg = configuration({
    OPENROUTER_API_KEY: "router",
    LLM_API_KEY: "other",
    LLM_REVIEW_MODEL: "openai/gpt-4.1-mini",
  });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer router");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    calls.push(body.model);
    if (calls.length === 2)
      assert.equal(
        JSON.parse(body.messages[1].content).draft[0].meaning,
        "flower",
      );
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              items: [
                {
                  index: 0,
                  meaning: calls.length === 1 ? "flower" : "dandelion",
                },
              ],
            }),
          },
        },
      ],
    });
  });
  const rows = await createModel(cfg)(
    [{ word: "кульбабою", example: "" }],
    true,
  );
  assert.equal(rows[0].meaning, "dandelion");
  assert.deepEqual(calls, [
    "google/gemini-3.1-flash-lite",
    "openai/gpt-4.1-mini",
  ]);
});
test("OpenRouter cannot silently use a different key or accept invalid model IDs", () => {
  assert.throws(
    () => configuration({ LLM_PROVIDER: "openrouter", LLM_API_KEY: "other" }),
    /OPENROUTER_API_KEY/,
  );
  assert.throws(
    () => configuration({ OPENROUTER_API_KEY: "router", LLM_MODEL: "wrong" }),
    /provider\/model/,
  );
  assert.equal(
    configuration({ LLM_PROVIDER: "cloudflare", OPENROUTER_API_KEY: "router" })
      .provider,
    "cloudflare",
  );
});
