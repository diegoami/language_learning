const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const valid = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const cookie = "__Host-wayword=";
const cookieOpts = "; HttpOnly; Secure; SameSite=Lax; Path=/";
function redirect(url, value = "", age = 0) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: url,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "Set-Cookie": cookie + value + cookieOpts + "; Max-Age=" + age,
    },
  });
}
async function oauth(req, env, url) {
  const home = env.ORIGIN + env.APP_PATH,
    callback = url.origin + "/callback";
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET)
    return redirect(home + "#setup");
  const params = url.searchParams;
  if (url.pathname === "/login") {
    const challenge = params.get("challenge");
    if (!valid(challenge)) return redirect(home + "#failed");
    const state = random(),
      verifier = random();
    const code_challenge = btoa(
      String.fromCharCode(
        ...new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(verifier),
          ),
        ),
      ),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const query = new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      redirect_uri: callback,
      state,
      code_challenge,
      code_challenge_method: "S256",
      scope: "",
    });
    return redirect(
      "https://github.com/login/oauth/authorize?" + query,
      [state, challenge, verifier].join("."),
      600,
    );
  }
  const [state, challenge, verifier] = (
    req.headers
      .get("Cookie")
      ?.split(/; */)
      .find((v) => v.startsWith(cookie))
      ?.slice(cookie.length) || ""
  ).split(".");
  if (
    ![state, challenge, verifier].every(valid) ||
    state !== params.get("state") ||
    !params.get("code")
  )
    return redirect(home + "#failed");
  const headers = { Accept: "application/json", "User-Agent": "Wayword-sync" };
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers,
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      redirect_uri: callback,
      code: params.get("code"),
      code_verifier: verifier,
    }),
  });
  const access = res.ok && (await res.json()).access_token;
  if (!access) return redirect(home + "#failed");
  const user = await fetch("https://api.github.com/user", {
    headers: { ...headers, Authorization: "Bearer " + access },
  });
  if (!user.ok || String((await user.json()).id) !== env.GITHUB_USER_ID)
    return redirect(home + "#denied");
  const ticket = random();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires < unixepoch()"),
    env.DB.prepare("DELETE FROM tickets WHERE expires < unixepoch()"),
    env.DB.prepare("INSERT INTO tickets VALUES(?,?,?,unixepoch()+90)").bind(
      await digest(ticket),
      env.GITHUB_USER_ID,
      challenge,
    ),
  ]);
  return redirect(home + "#ticket=" + ticket);
}
// Append-only reviews. Authentication happens before any D1 operation.
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin");
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (origin && origin !== env.ORIGIN)
      return new Response(null, { status: 403 });
    if (origin)
      Object.assign(headers, {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Headers": "Authorization, Content-Type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Max-Age": "600",
      });
    const reply = (status, data) => Response.json(data, { status, headers });
    if (req.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    if (req.method === "GET" && ["/login", "/callback"].includes(url.pathname))
      return oauth(req, env, url);
    if (req.method !== "POST") return reply(404, {});
    if (url.pathname === "/exchange") {
      const { ticket, nonce } = (await req.json().catch(() => null)) || {};
      if (!valid(ticket) || !valid(nonce)) return reply(400, {});
      const match = await env.DB.prepare(
        "DELETE FROM tickets WHERE digest=? AND challenge=? AND expires>unixepoch() RETURNING owner",
      )
        .bind(await digest(ticket), await digest(nonce))
        .first();
      if (!match || match.owner !== env.GITHUB_USER_ID) return reply(401, {});
      const token = random();
      await env.DB.prepare(
        "INSERT INTO sessions VALUES(?,?,unixepoch()+2592000)",
      )
        .bind(await digest(token), match.owner)
        .run();
      return reply(200, { token });
    }
    const token = /^Bearer ([a-f0-9]{64})$/.exec(
      req.headers.get("Authorization") || "",
    )?.[1];
    if (!token) return reply(401, {});
    const hash = await digest(token);
    const owner = await env.DB.prepare(
      "SELECT owner FROM sessions WHERE digest=? AND expires>unixepoch()",
    )
      .bind(hash)
      .first("owner");
    if (owner !== env.GITHUB_USER_ID) return reply(401, {});
    if (url.pathname === "/logout") {
      await env.DB.prepare("DELETE FROM sessions WHERE digest=?")
        .bind(hash)
        .run();
      return reply(200, {});
    }
    if (url.pathname !== "/reviews") return reply(404, {});
    if (!owner) return reply(401, {});
    if (
      !req.headers.get("Content-Type")?.startsWith("application/json") ||
      Number(req.headers.get("Content-Length")) > 524288
    )
      return reply(400, {});
    const {
      scope,
      events,
      cursor,
      cards = [],
      cardCursor,
    } = (await req.json().catch(() => null)) || {};
    if (
      typeof scope !== "string" ||
      !/^wayword-v1\/[\w.-]{1,80}\/[\w-]{2,20}\/[\w-]{2,20}$/.test(scope) ||
      !Number.isSafeInteger(cursor) ||
      cursor < 0 ||
      !Array.isArray(cards) ||
      cards.length > 20 ||
      ((cards.length || cardCursor !== undefined) &&
        (!Number.isSafeInteger(cardCursor) || cardCursor < 0)) ||
      !cards.every(
        (c) =>
          c &&
          typeof c.id === "string" &&
          /^local-[\w-]{1,140}$/.test(c.id) &&
          ["word", "meaning", "source"].every(
            (k) => typeof c[k] === "string" && c[k].trim(),
          ) &&
          typeof c.example === "string" &&
          ["target", "origin", "gloss"].every(
            (k) => c[k] === undefined || typeof c[k] === "string",
          ) &&
          (c.seconds === undefined ||
            (Number.isSafeInteger(c.seconds) && c.seconds >= 0)) &&
          JSON.stringify(c).length <= 65536,
      ) ||
      !Array.isArray(events) ||
      events.length > 40 ||
      !events.every(
        (r) =>
          r &&
          typeof r.event === "string" &&
          /^[\w-]{8,100}$/.test(r.event) &&
          typeof r.id === "string" &&
          r.id.length > 0 &&
          r.id.length <= 150 &&
          Number.isSafeInteger(r.at) &&
          r.at > 0 &&
          r.at <= Date.now() + 86400000 &&
          [0, 1, 2, 3].includes(r.score) &&
          Number.isFinite(r.days) &&
          r.days > 0 &&
          r.days <= 100000,
      )
    )
      return reply(400, {});
    const ops = events.map((r) =>
      env.DB.prepare(
        "INSERT INTO reviews(owner,scope,event,card,at,score,days) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,scope,event) DO NOTHING",
      ).bind(owner, scope, r.event, r.id, r.at, r.score, r.days),
    );
    ops.push(
      env.DB.prepare(
        "SELECT seq,event,card AS id,at,score,days FROM reviews WHERE owner=? AND scope=? AND seq>? ORDER BY seq LIMIT 200",
      ).bind(owner, scope, cursor),
    );
    // Older clients only request the review feed.
    if (cardCursor !== undefined) {
      for (const {
        id,
        word,
        meaning,
        source,
        example,
        target,
        origin,
        gloss,
        seconds,
      } of cards) {
        const payload = JSON.stringify({
          id,
          word,
          meaning,
          source,
          example,
          target,
          origin,
          gloss,
          seconds,
        });
        ops.push(
          env.DB.prepare(
            "INSERT INTO vocabulary(owner,scope,card,payload) VALUES(?,?,?,?) ON CONFLICT(owner,scope,card) DO NOTHING",
          ).bind(owner, scope, id, payload),
        );
      }
      ops.push(
        env.DB.prepare(
          "SELECT seq,payload FROM vocabulary WHERE owner=? AND scope=? AND seq>? ORDER BY seq LIMIT 100",
        ).bind(owner, scope, cardCursor),
      );
    }
    const result = await env.DB.batch(ops);
    const rows = result[events.length].results;
    if (cardCursor === undefined) return reply(200, { rows });
    return reply(200, {
      rows,
      cards: result
        .at(-1)
        .results.map(({ seq, payload }) => ({
          ...JSON.parse(payload),
          cardSeq: seq,
        })),
    });
  },
};
