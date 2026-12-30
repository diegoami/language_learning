import { deck, scope } from "./profile.mjs";
import markedSentences from "../web/marked.js";
import { createRemoteJWKSet, jwtVerify } from "jose";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export function authorizedWorkflow(p, env) {
  const repo = env.REPOSITORY;
  return Boolean(
    repo &&
      env.REPOSITORY_ID &&
      p.repository_id === env.REPOSITORY_ID &&
      p.repository === repo &&
      p.repository_visibility === "private" &&
      p.ref === "refs/heads/main" &&
      p.workflow_ref ===
        repo + "/.github/workflows/process.yml@refs/heads/main" &&
      ["schedule", "workflow_dispatch"].includes(p.event_name),
  );
}
export async function allowed(req, env) {
  try {
    const { payload: p } = await jwtVerify(
      (req.headers.get("Authorization") || "").replace(/^Bearer /, ""),
      keys,
      { issuer, audience: new URL(req.url).origin, algorithms: ["RS256"] },
    );
    return authorizedWorkflow(p, env);
  } catch {
    return false;
  }
}
const normalize = markedSentences.key;
const starterKeys = new Set(
  deck.cards.flatMap((c) => markedSentences.keys(c.word)),
);
async function practice(sql, owner) {
  const { results } = await sql(
    "SELECT seq,json_extract(payload,'$.word') AS word FROM vocabulary WHERE owner=? AND scope=?",
    owner,
    scope,
  ).all();
  const keys = new Set(starterKeys);
  let version = 0;
  for (const row of results) {
    version = Math.max(version, row.seq);
    for (const k of markedSentences.keys(row.word)) keys.add(k);
  }
  return { keys, version };
}
const str = (s, max) => typeof s === "string" && s.length <= max && s.trim();
const emptyField = (field) =>
  `trim(coalesce(json_extract(payload,'$.${field}'),''),char(9)||char(10)||char(13)||' ')=''`;
const uncertain =
  "decision='pending' AND json_extract(payload,'$.quality.verdict')='uncertain'";
const validCutoff = (n) => [0, 500, 1000, 2000, 3000, 5000].includes(n);
const missing = `decision='pending' AND (${emptyField("meaning")} OR ${emptyField("example")})`;
function translated(value) {
  const meaning = str(value, 500);
  return meaning &&
    /[a-z]/i.test(meaning) &&
    !/^(?:unknown|n\/?a|null|undefined|no translation|untranslated|not available)[.!]?$/i.test(
      meaning,
    )
    ? meaning
    : "";
}

// The owner's marked input, not a model response, determines which targets
// can enter practice. Keep the accepted record for archiving and deduplication.
async function saveMarked(env, sql, job, owner) {
  const marks = new Map(
    (job.kind === "words"
      ? markedSentences.words(job.input)
      : markedSentences(job.input)
    ).map((c) => [normalize(c.word), c]),
  );
  const rows = await sql(
    "SELECT term,payload FROM proposals WHERE job=? AND decision='pending'",
    job.id,
  ).all();
  const { keys: seen } = await practice(sql, owner);
  let ops = [];
  for (const { term, payload } of rows.results) {
    const original = marks.get(term);
    const card = JSON.parse(payload);
    if (
      !original ||
      card.word !== original.word ||
      (job.kind === "sentences" && card.example !== original.example) ||
      !translated(card.meaning) ||
      seen.has(term)
    )
      continue;
    const id = "local-" + crypto.randomUUID();
    const saved = { ...card, ...original, example: card.example, id };
    delete saved.quality;
    const json = JSON.stringify(saved);
    // Link the decision to this exact insert. An intervening rejection, retry,
    // manual acceptance or expired lease must never create a second card.
    ops.push(
      sql(
        `INSERT INTO vocabulary(owner,scope,card,payload)
      SELECT ?,?,?,? FROM proposals p JOIN intake i ON i.id=p.job
      WHERE p.job=? AND p.term=? AND p.payload=? AND p.decision='pending'
      AND i.lease=? AND i.kind IN ('sentences','words') AND i.status IN ('running','repair_running')
      AND NOT EXISTS(SELECT 1 FROM vocabulary WHERE owner=? AND scope=? AND json_extract(payload,'$.word')=?)`,
        owner,
        scope,
        id,
        json,
        job.id,
        term,
        payload,
        job.lease,
        owner,
        scope,
        card.word,
      ),
      sql(
        `UPDATE proposals SET decision='accepted',payload=?,updated=unixepoch()
        WHERE term=? AND job=? AND decision='pending' AND EXISTS(
          SELECT 1 FROM vocabulary WHERE owner=? AND scope=? AND card=?)`,
        json,
        term,
        job.id,
        owner,
        scope,
        id,
      ),
    );
    if (ops.length >= 60) {
      await env.DB.batch(ops);
      ops = [];
    }
  }
  if (ops.length) await env.DB.batch(ops);
}

export async function inbox(env, body, runner, reply) {
  const { action, id, kind, input, label, term } = body;
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args);
  const owner = env.GITHUB_USER_ID;
  const ok = (data) => reply(200, data || {}),
    bad = () => reply(400, {});
  if (runner) {
    if (action === "ping") return ok({ language: deck.language });
    if (action === "enrich") {
      if (!env.AI) return reply(503, {});
      const messages = body.messages;
      if (
        !Array.isArray(messages) ||
        messages.length !== 2 ||
        JSON.stringify(messages).length > 12000
      )
        return bad();
      try {
        const result = await env.AI.run("@cf/google/gemma-4-26b-a4b-it", {
          messages,
          max_tokens: 3000,
          chat_template_kwargs: { enable_thinking: false },
          temperature: 0.1,
        });
        if (result.choices?.[0]?.finish_reason === "length")
          return ok({ issue: "output truncated" });
        return ok({
          text: result.choices?.[0]?.message?.content || result.response,
        });
      } catch (error) {
        const status = Number(error?.status || error?.statusCode);
        return reply(
          [400, 401, 403, 429, 500, 502, 504].includes(status) ? status : 503,
          {},
        );
      }
    }
    if (action === "claim") {
      const lease = crypto.randomUUID();
      const job = await sql(
        "UPDATE intake SET status=CASE WHEN status LIKE 'explain_%' THEN 'explain_running' WHEN status LIKE 'quality_%' THEN 'quality_running' WHEN status LIKE 'repair_%' THEN 'repair_running' ELSE 'running' END,lease=?,updated=unixepoch() WHERE id=(SELECT id FROM intake WHERE status IN ('queued','repair_queued','quality_queued','explain_queued') OR (status IN ('running','repair_running','quality_running','explain_running') AND updated<unixepoch()-1200) ORDER BY updated LIMIT 1) RETURNING *",
        lease,
      ).first();
      if (!job) return ok({ job: null });
      if (
        job.status === "quality_running" ||
        job.status === "explain_running"
      ) {
        const explain = job.status === "explain_running";
        const rows = await sql(
          `SELECT term,payload FROM proposals WHERE job=? AND ${explain ? uncertain : "decision='pending'"} ORDER BY rowid`,
          job.id,
        ).all();
        return ok({
          job: {
            id: job.id,
            lease,
            mode: "quality",
            explain,
            cards: (rows.results || rows).map(({ term, payload }) => {
              const { word, meaning, example, target } = JSON.parse(payload);
              return { term, word, meaning, example, target };
            }),
          },
        });
      }
      if (job.status === "repair_running") {
        const rows = await sql(
          `SELECT term,payload FROM proposals WHERE job=? AND ${missing} ORDER BY rowid LIMIT 120`,
          job.id,
        ).all();
        return ok({
          job: {
            id: job.id,
            lease,
            mode: "repair",
            cards: (rows.results || rows).map((r) => ({
              term: r.term,
              ...JSON.parse(r.payload),
            })),
          },
        });
      }
      const known = await sql(
        "SELECT json_extract(payload,'$.word') AS word FROM vocabulary WHERE owner=? AND scope=? UNION SELECT term AS word FROM proposals UNION SELECT json_extract(payload,'$.target') AS word FROM proposals WHERE length(json_extract(payload,'$.target'))>0",
        owner,
        scope,
      ).all();
      const terms = await sql(
        "SELECT decision,json_extract(payload,'$.word') AS word FROM proposals WHERE decision IN ('known','pending','accepted') UNION SELECT 'accepted',json_extract(payload,'$.word') FROM vocabulary WHERE owner=? AND scope=?",
        owner,
        scope,
      ).all();
      job.mastered = terms.results
        .filter((r) => r.decision === "known")
        .map((r) => r.word);
      job.existing = terms.results
        .filter((r) => r.decision !== "known")
        .map((r) => r.word);
      return ok({ job, known: (known.results || known).map((x) => x.word) });
    }
    if (!str(id, 60) || !str(body.lease, 60)) return bad();
    const job = await sql(
      "SELECT * FROM intake WHERE id=? AND lease=? AND status IN ('running','repair_running','quality_running','explain_running')",
      id,
      body.lease,
    ).first();
    if (!job) return reply(409, {});
    if (action === "finish") {
      if (
        ["words", "sentences"].includes(job.kind) &&
        ["running", "repair_running"].includes(job.status)
      )
        await saveMarked(env, sql, job, owner);
      const status = body.failed ? "failed" : "ready";
      await sql(
        "UPDATE intake SET status=?,note=?,lease=NULL,updated=unixepoch() WHERE id=? AND lease=?",
        status,
        String(body.note || "").slice(0, 200),
        id,
        body.lease,
      ).run();
      return ok();
    }
    if (job.status === "quality_running" || job.status === "explain_running") {
      const explain = job.status === "explain_running";
      if (
        action !== "assess" ||
        !Array.isArray(body.cards) ||
        !body.cards.length ||
        body.cards.length > 10
      )
        return bad();
      const ops = [];
      for (const row of body.cards) {
        if (
          !str(row?.term, 160) ||
          !["ok", "suggestion", "uncertain"].includes(row.verdict)
        )
          return bad();
        const quality = {
          verdict: explain ? "uncertain" : row.verdict,
          ...(row.word && str(row.word, 160) ? { word: row.word.trim() } : {}),
          reason: String(row.reason || "").slice(0, 400),
          meaning: String(row.meaning || "").slice(0, 500),
          example: String(row.example || "").slice(0, 1200),
        };
        ops.push(
          sql(
            `UPDATE proposals SET payload=json_set(payload,'$.quality',json(?)) WHERE job=? AND term=? AND ${explain ? uncertain : "decision='pending'"} AND EXISTS(SELECT 1 FROM intake WHERE id=? AND lease=? AND status=?)`,
            JSON.stringify(quality),
            id,
            row.term,
            id,
            body.lease,
            job.status,
          ),
        );
      }
      const result = await env.DB.batch(ops);
      return ok({
        reviewed: result.reduce((n, x) => n + (x.meta?.changes || 0), 0),
      });
    }
    if (job.status === "repair_running") {
      if (
        action !== "fill" ||
        !Array.isArray(body.cards) ||
        body.cards.length > 15
      )
        return bad();
      const ops = [];
      for (const row of body.cards) {
        if (!str(row?.term, 160)) return bad();
        for (const [field, max] of [
          ["meaning", 500],
          ["example", 1200],
        ]) {
          const value =
            ["words", "sentences"].includes(job.kind) && field === "meaning"
              ? translated(row[field])
              : str(row[field], max);
          if (!value) continue;
          const generated =
            field === "example" ? ",'$.generated',json('true')" : "";
          ops.push(
            sql(
              `UPDATE proposals SET payload=json_remove(json_set(payload,'$.${field}',?${generated}),'$.quality') WHERE job=? AND term=? AND decision='pending' AND ${emptyField(field)} AND EXISTS(SELECT 1 FROM intake WHERE id=? AND lease=? AND status='repair_running')`,
              value,
              id,
              row.term,
              id,
              body.lease,
            ),
          );
        }
      }
      const results = ops.length ? await env.DB.batch(ops) : [];
      return ok({
        filled: results.reduce((n, r) => n + (r.meta?.changes || 0), 0),
      });
    }
    if (
      action !== "propose" ||
      !Array.isArray(body.cards) ||
      !body.cards.length ||
      body.cards.length > 35
    )
      return bad();
    const { keys } = await practice(sql, owner);
    const ops = [];
    for (const c of body.cards) {
      if (!str(c?.word, 160) || !/\p{L}/u.test(c.word)) return bad();
      if (keys.has(normalize(c.word))) continue;
      const card = {
        ...(str(c.lemma, 160) ? { lemma: normalize(c.lemma) } : {}),
        ...(Number.isInteger(c.rank) && c.rank > 0 ? { rank: c.rank } : {}),
        generated: c.generated === true,
        word: c.word.trim(),
        meaning: ["words", "sentences"].includes(job.kind)
          ? translated(c.meaning)
          : String(c.meaning || "").slice(0, 500),
        example: String(c.example || "").slice(0, 1200),
        target: String(c.target || "").slice(0, 160),
        source:
          job.kind === "words"
            ? "Words"
            : job.kind === "unstructured"
              ? "Unstructured"
              : job.kind === "sentences"
                ? "Sentences"
                : job.kind === "transcript"
                  ? "Transcript"
                  : job.kind === "reverso"
                    ? "Reverso"
                    : "Article",
        origin:
          job.kind === "url"
            ? job.input
            : job.kind === "reverso"
              ? "Reverso"
              : job.label,
      };
      if (
        ["words", "sentences"].includes(job.kind) &&
        Number.isSafeInteger(c.offset) &&
        c.offset >= 0 &&
        card.example.startsWith(card.target, c.offset)
      )
        card.offset = c.offset;
      if (Number.isSafeInteger(c.seconds) && c.seconds >= 0)
        card.seconds = c.seconds;
      ops.push(
        sql(
          "INSERT OR IGNORE INTO proposals(term,job,payload) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM intake WHERE id=? AND lease=?) AND NOT EXISTS(SELECT 1 FROM proposals WHERE decision='known' AND (term=? OR json_extract(payload,'$.lemma')=?))",
          normalize(card.word),
          id,
          JSON.stringify(card),
          id,
          body.lease,
          normalize(card.word),
          card.lemma ?? normalize(card.word),
        ),
      );
    }
    const results = ops.length ? await env.DB.batch(ops) : [];
    return ok({
      added: results.reduce((n, r) => n + (r.meta?.changes || 0), 0),
    });
  }
  if (action === "submit") {
    if (
      !["sentences", "words", "unstructured"].includes(kind) ||
      !str(input, 160000) ||
      !str(label, 120)
    )
      return bad();
    if (kind === "sentences" || kind === "words") {
      try {
        if (kind === "words") markedSentences.words(input);
        else markedSentences(input);
      } catch {
        return bad();
      }
    }
    const uuid = crypto.randomUUID();
    await sql(
      "INSERT INTO intake(id,kind,label,input,cutoff) VALUES(?,?,?,?,?)",
      uuid,
      kind,
      label.trim(),
      input.trim(),
      validCutoff(body.cutoff) ? body.cutoff : 1000,
    ).run();
    return ok({ id: uuid });
  }
  if (action === "jobs") {
    const rows = await sql(
      `SELECT id,kind,label,cutoff,replace(replace(replace(status,'repair_',''),'quality_',''),'explain_','') AS status,note,updated,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND decision='pending') AS pending,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND decision='accepted' AND coalesce(json_extract(payload,'$.archived'),0)=0) AS practicing,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND ${uncertain}) AS uncertain,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND decision='pending' AND json_extract(payload,'$.quality.verdict') IS NOT NULL) AS reviewed,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND decision='pending' AND ${emptyField("meaning")}) AS translations,
        (SELECT count(*) FROM proposals WHERE job=intake.id AND decision='pending' AND ${emptyField("example")}) AS examples
        FROM intake WHERE kind IN ('reverso','sentences','words','unstructured') AND (status NOT IN ('ready','failed') OR rowid IN (SELECT rowid FROM intake WHERE kind IN ('reverso','sentences','words','unstructured') AND status IN ('ready','failed') ORDER BY updated DESC,rowid DESC LIMIT ?))
        ORDER BY CASE replace(replace(replace(status,'repair_',''),'quality_',''),'explain_','') WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,updated DESC,rowid DESC`,
      100,
    ).all();
    return ok({ jobs: rows.results || rows });
  }
  if (
    ["explain", "quality", "repair", "refresh"].includes(action) &&
    str(id, 60) &&
    !(await sql(
      "SELECT id FROM intake WHERE id=? AND kind IN ('sentences','reverso','words','unstructured')",
      id,
    ).first())
  )
    return bad();
  if (action === "explain" && str(id, 60)) {
    await sql(
      `UPDATE intake SET status='explain_queued',updated=unixepoch(),note='Explaining uncertain entries' WHERE id=? AND status IN ('failed','ready') AND EXISTS(SELECT 1 FROM proposals WHERE job=? AND ${uncertain})`,
      id,
      id,
    ).run();
    return ok();
  }
  if (action === "quality" && str(id, 60)) {
    await sql(
      "UPDATE intake SET status='quality_queued',updated=unixepoch(),note='Reviewing translations and examples' WHERE id=? AND status IN ('failed','ready') AND EXISTS(SELECT 1 FROM proposals WHERE job=? AND decision='pending')",
      id,
      id,
    ).run();
    return ok();
  }
  if (action === "repair" && str(id, 60)) {
    await sql(
      `UPDATE intake SET status='repair_queued',updated=unixepoch(),note='Filling missing translations and examples' WHERE id=? AND status IN ('failed','ready') AND EXISTS(SELECT 1 FROM proposals WHERE job=? AND ${missing})`,
      id,
      id,
    ).run();
    return ok();
  }
  if (action === "refresh" && str(id, 60)) {
    await sql(
      "UPDATE intake SET status='queued',updated=unixepoch(),note='',cutoff=coalesce(?,cutoff) WHERE id=? AND kind IN ('sentences','reverso','words','unstructured') AND status IN ('failed','ready')",
      validCutoff(body.cutoff) ? body.cutoff : null,
      id,
    ).run();
    return ok();
  }
  if (
    action === "list" &&
    [
      "pending",
      "rejected",
      "accepted",
      "known",
      "filtered",
      "duplicate",
    ].includes(body.status)
  ) {
    const rows = await sql(
      "SELECT term,job,payload FROM proposals WHERE decision=? ORDER BY updated DESC,rowid",
      body.status,
    ).all();
    return ok({
      library: (
        await sql(
          "SELECT payload FROM vocabulary WHERE owner=? AND scope=?",
          owner,
          scope,
        ).all()
      ).results.map(({ payload }) => {
        const { id, word, meaning, archived } = JSON.parse(payload);
        return { id, word, meaning, archived };
      }),
      items: (rows.results || rows).map((r) => ({
        ...JSON.parse(r.payload),
        term: r.term,
        job: r.job,
      })),
    });
  }
  if (!str(term, 160)) return bad();
  if (action === "archive" || action === "unarchive") {
    const archived = action === "archive" ? 1 : 0;
    // Advance the sync cursor without changing the card ID or its review history.
    const result = await env.DB.batch([
      sql(
        "UPDATE vocabulary SET seq=(SELECT max(seq)+1 FROM vocabulary),payload=json_set(payload,'$.archived',?) WHERE owner=? AND scope=? AND card=(SELECT json_extract(payload,'$.id') FROM proposals WHERE term=? AND decision='accepted') AND coalesce(json_extract(payload,'$.archived'),0)<>?",
        archived,
        owner,
        scope,
        term,
        archived,
      ),
      sql(
        "UPDATE proposals SET payload=json_set(payload,'$.archived',?) WHERE term=? AND decision='accepted' AND EXISTS(SELECT 1 FROM vocabulary WHERE owner=? AND scope=? AND card=json_extract(proposals.payload,'$.id') AND json_extract(payload,'$.archived')=?)",
        archived,
        term,
        owner,
        scope,
        archived,
      ),
    ]);
    return result[1].meta.changes ? ok() : reply(409, {});
  }
  if (action === "know" || action === "unlearn" || action === "unfilter") {
    const result = await sql(
      "UPDATE proposals SET decision=?,updated=unixepoch() WHERE term=? AND decision=?",
      action === "know" ? "known" : "pending",
      term,
      action === "know"
        ? "pending"
        : action === "unfilter"
          ? "filtered"
          : "known",
    ).run();
    return (result.meta ?? result).changes ? ok() : reply(409, {});
  }
  if (["reject", "restore", "dismiss"].includes(action)) {
    if (action === "restore") {
      const word = await sql(
        "SELECT json_extract(payload,'$.word') AS word FROM proposals WHERE term=? AND decision='rejected'",
        term,
      ).first("word");
      if (!word) return reply(409, {});
      const { keys } = await practice(sql, owner);
      if (keys.has(normalize(word))) return reply(409, { duplicate: true });
    }
    const result = await sql(
      "UPDATE proposals SET decision=?,payload=json_remove(payload,'$.recheck'),updated=unixepoch() WHERE term=? AND decision=?",
      action === "restore" ? "pending" : "rejected",
      term,
      action === "reject" ? "pending" : "rejected",
    ).run();
    return (result.meta ?? result).changes ? ok() : reply(409, {});
  }
  if (action === "accept" && str(body.meaning, 500) && str(body.word, 160)) {
    const row = await sql(
      "SELECT payload FROM proposals WHERE term=? AND decision='pending'",
      term,
    ).first();
    if (!row) return reply(409, {});
    const card = {
      ...JSON.parse(row.payload),
      id: "local-" + crypto.randomUUID(),
      meaning: body.meaning.trim(),
      word: body.word.trim(),
      example: String(body.example || "").slice(0, 1200),
    };
    const { keys, version } = await practice(sql, owner);
    if (keys.has(normalize(card.word))) return reply(409, { duplicate: true });
    delete card.recheck;
    delete card.quality;
    if (!card.example.includes(card.target)) card.target = "";
    const payload = JSON.stringify(card);
    // A concurrent insert invalidates the normalized snapshot. Retry after reload.
    const result = await env.DB.batch([
      sql(
        `INSERT INTO vocabulary(owner,scope,card,payload)
        SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM proposals WHERE term=? AND decision='pending')
        AND (SELECT coalesce(max(seq),0) FROM vocabulary WHERE owner=? AND scope=?)=?`,
        owner,
        scope,
        card.id,
        payload,
        term,
        owner,
        scope,
        version,
      ),
      sql(
        `UPDATE proposals SET decision='accepted',payload=?,updated=unixepoch()
        WHERE term=? AND decision='pending' AND EXISTS(SELECT 1 FROM vocabulary WHERE owner=? AND scope=? AND card=?)`,
        payload,
        term,
        owner,
        scope,
        card.id,
      ),
    ]);
    if (!result[1].meta.changes) return reply(409, {});
    return ok();
  }
  return bad();
}
