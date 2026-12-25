const root = self.registration.scope;
const assets = [
  "./",
  "index.html",
  "deck.js",
  "offline.js",
  "../app.js",
  "../sync.js",
  "../sources.js",
  "../style.css",
  "../coast.svg",
].map((p) => new URL(p, root).href);
const name = "wayword-assets-" + root;
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(name).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || !assets.includes(e.request.url)) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(name);
      try {
        const r = await fetch(e.request);
        if (r.ok) await cache.put(e.request, r.clone());
        return r;
      } catch {
        return (await cache.match(e.request)) || Response.error();
      }
    })(),
  );
});
