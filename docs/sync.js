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

  async function exchange(secret, scope, events, cursor) {
    const response = await fetch(endpoint, {
      method: "POST",
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ scope, events, cursor }),
      signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401) throw new Error("Expired");
    if (!response.ok) throw new Error("Sync failed");
    return (await response.json()).rows;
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
      const known = new Set(deck.cards.map((c) => c.id));
      for (const r of snapshot.reviews) {
        if (!r.event) r.event = "legacy-" + r.at + "-" + r.id + "-" + r.score;
      }
      let changed = false;
      for (;;) {
        const events = snapshot.reviews
          .filter((r) => known.has(r.id) && !r.seq)
          .slice(0, 40);
        const rows = await exchange(
          secret,
          scope,
          events,
          snapshot.cursor || 0,
        );
        if (!active()) return;
        const byId = new Map(snapshot.reviews.map((r) => [r.event, r]));
        for (const row of rows) {
          if (!byId.has(row.event)) changed = true;
          byId.set(row.event, { ...row, due: row.at + row.days * 86400000 });
          snapshot.cursor = row.seq;
        }
        snapshot.reviews = [...byId.values()].sort(
          (a, b) => a.at - b.at || a.event.localeCompare(b.event),
        );
        save();
        if (
          rows.length < 200 &&
          !snapshot.reviews.some((r) => known.has(r.id) && !r.seq)
        )
          break;
        if (!rows.length && !pending) throw new Error("Missing acknowledgment");
      }
      if (changed && (page === 2 || (page === 0 && !shown))) render();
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
    const hex = (bytes) =>
      Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
    const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = hex(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)),
    );
    sessionStorage.setItem("wayword-nonce", nonce);
    location.assign(api + "/login?challenge=" + challenge);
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
  if (fragment) {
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
const syncSettings = document.currentScript.dataset;
if (syncSettings.endpoint && location.origin === syncSettings.origin)
  connectSync(syncSettings.endpoint);
