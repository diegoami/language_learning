import { fsrs, createEmptyCard } from "ts-fsrs";
export const day = 86400000;
export const defaults = { retention: 90, updated: 0 };
export function validSettings(s) {
  return (
    s &&
    Number.isInteger(s.retention) &&
    s.retention >= 70 &&
    s.retention <= 97 &&
    Number.isSafeInteger(s.updated) &&
    s.updated > 0
  );
}
// Old events have no mode. Their shared history seeds each independent schedule.
// The event namespace survives old clients and backups without changing card IDs.
export function compare(a, b) {
  return a.at - b.at || (a.event === b.event ? 0 : a.event < b.event ? -1 : 1);
}
export function schedule(reviews, mode, settings = defaults) {
  const engine = fsrs({
    request_retention: settings.retention / 100,
    enable_fuzz: false,
    enable_short_term: false,
  });
  const cards = new Map(),
    seen = new Set();
  function choices(id, at) {
    const date = new Date(at);
    return engine.repeat(cards.get(id) ?? createEmptyCard(date), date);
  }
  for (const r of [...reviews].sort(compare)) {
    const tag = /^fsrs1-([0-3])-/.exec(r.event);
    if (tag && Number(tag[1]) !== mode) continue;
    if (r.event && seen.has(r.event)) continue;
    if (r.event) seen.add(r.event);
    const prev = cards.get(r.id),
      date = new Date(r.at);
    cards.set(
      r.id,
      engine.next(prev ?? createEmptyCard(date), date, r.score + 1).card,
    );
  }
  return {
    cards,
    intervals(id, at) {
      const results = choices(id, at);
      return [1, 2, 3, 4].map(
        (grade) => (results[grade].card.due.getTime() - at) / day,
      );
    },
  };
}
export function label(days) {
  if (days < 1 / 24) return Math.round(days * 1440) + " min";
  if (days < 1) return Math.round(days * 24) + " hr";
  return days + " day" + (days === 1 ? "" : "s");
}

// Keep both queues accessible even when there are hundreds of unseen cards.
export function practiceQueue(
  pool,
  cards,
  reviews,
  rank,
  now,
  dueFirst = false,
) {
  const seen = new Set(reviews.map((r) => r.id));
  const fresh = pool
    .filter((c) => !cards.has(c.id))
    .sort(
      (a, b) =>
        Number(seen.has(a.id)) - Number(seen.has(b.id)) ||
        rank(a.id) - rank(b.id),
    );
  const due = pool
    .filter((c) => cards.get(c.id)?.due <= now)
    .sort(
      (a, b) =>
        cards.get(a.id).due - cards.get(b.id).due || rank(a.id) - rank(b.id),
    );
  return {
    fresh: fresh.length,
    due: due.length,
    next: dueFirst ? (due[0] ?? fresh[0]) : (fresh[0] ?? due[0]),
  };
}
