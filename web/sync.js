"use strict";
// Reviews are an append-only log. Server sequence numbers acknowledge delivery.
// The cursor and its rows live in the same localStorage document.
async function connectSync(endpoint) {
  const credential = "wayword-token/" + endpoint;
  const panel = document.querySelector("#sync");
  panel.hidden = false;
  document.querySelector("#syncButton").hidden = false;
  const status = document.querySelector("#syncStatus");
  const button = document.querySelector("#syncButton");
  const api = new URL(endpoint).origin;
  let token = localStorage.getItem(credential) || "";
  let running = false,
    pending = false;
  let generation = 0;
  const report = (text) => {
    status.textContent = text;
    button.textContent = text;

    document.querySelector("#disconnect").hidden = !token;
    document.querySelector("#connect").textContent = token
      ? "Sync now"
      : "Sign in with GitHub";
  };
  button.onclick = () => document.querySelector("#manage").click();

  async function exchange(secret, scope, events, cursor, cards, cardCursor) {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        scope,
        events,
        cursor,
        cards,
        cardCursor,
        settings: state.settings ?? null,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401) throw new Error("Expired");
    if (!response.ok) throw new Error("Sync failed");
    return response.json();
  }
  async function sync() {
    if (!token) return report("Set up sync");
    if (!navigator.onLine) return report("Offline · saved locally");
    if (running) {
      pending = true;
      return;
    }
    running = true;
    const run = generation,
      scope = key,
      snapshot = state,
      secret = token;
    const active = () =>
      run === generation && key === scope && snapshot === state;
    report("Syncing…");
    try {
      for (const r of snapshot.reviews) {
        if (!r.event) r.event = "legacy-" + r.at + "-" + r.id + "-" + r.score;
      }
      let changed = false;
      for (;;) {
        const known = new Set(
          [...deck.cards, ...snapshot.added].map((c) => c.id),
        );
        const uploads = [];
        let size = 0;
        for (const c of snapshot.added) {
          if (c.cardSeq) continue;
          size += JSON.stringify(c).length;
          if (uploads.length && size > 120000) break;
          uploads.push(c);
          if (uploads.length === 20) break;
        }
        const events = snapshot.reviews
          .filter((r) => known.has(r.id) && !r.seq)
          .slice(0, 40);
        const { rows, cards, settings } = await exchange(
          secret,
          scope,
          events,
          snapshot.cursor || 0,
          uploads,
          snapshot.cardCursor || 0,
        );
        if (!active()) return;
        if (
          settings &&
          settings.updated >= (snapshot.settings?.updated ?? 0) &&
          JSON.stringify(settings) !== JSON.stringify(snapshot.settings)
        ) {
          snapshot.settings = settings;
          changed = true;
        }
        const library = new Map(snapshot.added.map((c) => [c.id, c]));
        for (const c of cards) {
          if (library.get(c.id)?.cardSeq !== c.cardSeq) changed = true;
          library.set(c.id, c);
          snapshot.cardCursor = c.cardSeq;
        }
        snapshot.added = [...library.values()];
        const byId = new Map(snapshot.reviews.map((r) => [r.event, r]));
        for (const row of rows) {
          if (!byId.has(row.event)) changed = true;
          byId.set(row.event, { ...row, due: row.at + row.days * 86400000 });
          snapshot.cursor = row.seq;
        }
        snapshot.reviews = [...byId.values()].sort(StudyFSRS.compare);
        save();
        if (
          rows.length < 200 &&
          cards.length < 100 &&
          !snapshot.added.some((c) => !c.cardSeq) &&
          !snapshot.reviews.some((r) => known.has(r.id) && !r.seq)
        )
          break;
        if (!rows.length && !cards.length && !pending)
          throw new Error("Missing acknowledgment");
      }
      if (
        changed &&
        (page === 2 ||
          (page === 0 && !shown) ||
          (page === 1 && !$("#add") && !$("input[type=search]")?.value))
      )
        render();
      report("Synced");
    } catch (e) {
      if (active())
        if (e.message === "Expired") {
          localStorage.removeItem(credential);
          token = "";
          report("Sign in again");
        } else report("Retry sync");
    } finally {
      running = false;
      if (pending) {
        pending = false;
        sync();
      }
    }
  }
  document.querySelector("#connect").onclick = async () => {
    if (token) return sync();
    if (location.pathname === "/study/") return location.reload();
    const hex = (bytes) =>
      Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
    const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = hex(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)),
    );
    sessionStorage.removeItem("wayword-cli");
    sessionStorage.setItem("wayword-nonce", nonce);
    location.assign(api + "/login?study=1&challenge=" + challenge);
  };
  document.querySelector("#disconnect").onclick = async () => {
    generation++;
    const old = token;
    token = "";
    localStorage.removeItem(credential);
    report("Set up sync");
    try {
      const response = await fetch(api + "/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + old },
      });
      if (!response.ok) throw Error();
    } catch {
      report("Signed out locally");
    }
  };
  const fragment = location.hash.slice(1);
  if (/^cli=[a-f0-9]{64}$/.test(fragment)) {
    history.replaceState(null, "", location.pathname);
    if (
      confirm(
        "Connect your local practice command? Continue only if you just ran login in your own terminal. This grants access to your vocabulary and reviews.",
      )
    ) {
      sessionStorage.setItem("wayword-cli", "pending");
      location.assign(api + "/login?study=1&challenge=" + fragment.slice(4));
      return;
    }
  } else if (
    fragment &&
    sessionStorage.getItem("wayword-cli") &&
    /^ticket=[a-f0-9]{64}$/.test(fragment) &&
    !sessionStorage.getItem("wayword-nonce")
  ) {
    history.replaceState(null, "", location.pathname);
    sessionStorage.removeItem("wayword-cli");
    const message = document.querySelector("#message");
    message.textContent =
      "Paste this one-time code only into your own terminal within 90 seconds. Never send it in chat.";
    const code = document.createElement("input");
    code.readOnly = true;
    code.value = fragment.slice(7);
    code.onclick = () => code.select();
    message.append(code);
    document.querySelector("dialog").showModal();
    setTimeout(() => code.remove(), 90000);
  } else if (fragment) {
    const nonce = sessionStorage.getItem("wayword-nonce");
    history.replaceState(null, "", location.pathname);
    sessionStorage.removeItem("wayword-nonce");
    try {
      if (!nonce || !fragment.startsWith("ticket=")) throw Error();
      const response = await fetch(api + "/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nonce, ticket: fragment.slice(7) }),
      });
      if (!response.ok) throw Error();
      token = (await response.json()).token;
      localStorage.setItem(credential, token);
    } catch {
      document.querySelector("#message").textContent =
        fragment === "setup"
          ? "The owner still needs to configure GitHub OAuth."
          : fragment === "denied"
            ? "This GitHub account is not allowed."
            : "Sign-in failed or expired. Please try again.";
      document.querySelector("dialog").showModal();
    }
  }
  window.addEventListener("online", sync);
  window.addEventListener("focus", sync);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sync();
  });
  setInterval(() => {
    if (!document.hidden && token) sync();
  }, 60000);
  window.syncNow = sync;
  sync();
}
if (location.protocol?.startsWith("http"))
  connectSync(location.origin + "/reviews");
