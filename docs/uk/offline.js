if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost")
) {
  navigator.serviceWorker
    .register("./sw.js")
    .catch(() => console.warn("Offline caching unavailable"));
}
