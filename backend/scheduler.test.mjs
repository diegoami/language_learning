import test from "node:test";
import assert from "node:assert/strict";
import {
  schedule,
  day,
  defaults,
  practiceQueue,
  validSettings,
} from "./scheduler.mjs";
const now = Date.UTC(2026, 1, 1);
const old = Object.freeze({
  at: now - day,
  id: "a",
  score: 2,
  days: 2,
  due: now + day,
  event: "old-event",
});
test("Replay preserves shared legacy history, isolates modes and merges offline events deterministically", () => {
  const x = { ...old, at: now, event: "fsrs1-0-desktop", score: 3 };
  const y = { ...x, event: "fsrs1-0-mobile", score: 1 };
  const a = schedule([y, x, old, x], 0),
    b = schedule([old, x, y], 0);
  assert.deepEqual(a.cards, b.cards);
  assert.equal(a.cards.get("a").reps, 3);
  assert.equal(schedule([old, x, y], 1).cards.get("a").reps, 1);
  assert.deepEqual(a.intervals("a", now + day), b.intervals("a", now + day));
});
test("Unlimited new and due cards, even with an old zero limit", () => {
  const pool = Array.from({ length: 1100 }, (_, i) => ({ id: String(i) }));
  const log = pool
    .slice(0, 550)
    .map(({ id }) => ({
      ...old,
      id,
      event: "review-" + id,
      at: now - 10 * day,
    }));
  log.push({ ...old, id: "550", event: "recent-event", at: now });
  const legacy = { retention: 90, daily: 0, updated: now };
  assert.ok(validSettings({ retention: 90, updated: now }));
  const { cards } = schedule(log, 0, legacy);
  const queue = (first) => practiceQueue(pool, cards, log, Number, now, first);
  assert.equal(queue(false).fresh, 549);
  assert.equal(queue(false).due, 550);
  assert.equal(queue(false).next.id, "551");
  assert.equal(queue(true).next.id, "0");
  assert.equal(
    practiceQueue(pool.slice(0, 551), cards, log, Number, now).next.id,
    "0",
  );
  assert.equal(
    practiceQueue([pool[550]], cards, log, Number, now).next,
    undefined,
  );
});
test("Predicted intervals match all four resulting schedules and adapt to retention", () => {
  for (const events of [[], [old]]) {
    const choices = schedule(events, 0).intervals("a", now);
    for (const [score, d] of choices.entries()) {
      const next = schedule(
        [...events, { ...old, at: now, score, event: "fsrs1-0-test" }],
        0,
      );
      assert.ok(d > 0);
      assert.equal(next.cards.get("a").due.getTime(), now + d * day);
    }
  }
  assert.ok(
    schedule([], 0, { ...defaults, retention: 95 }).intervals("a", now)[3] <
      schedule([], 0).intervals("a", now)[3],
  );
});

test("Day-only FSRS also reschedules old minute steps and lapses", () => {
  assert.deepEqual(schedule([], 0).intervals("a", now), [1, 2, 3, 8]);
  const history = [
    {
      ...old,
      at: now - 60000,
      days: 1 / 1440,
      score: 0,
      event: "fsrs1-0-first",
    },
    { ...old, at: now, days: 1 / 144, score: 2, event: "fsrs1-0-second" },
    {
      ...old,
      at: now + 5 * day,
      days: 1 / 144,
      score: 0,
      event: "fsrs1-0-lapse",
    },
  ];
  for (const retention of [70, 90, 97]) {
    for (let n = 0; n <= history.length; n++) {
      const plan = schedule(history.slice(0, n), 0, { ...defaults, retention });
      const at = n ? history[n - 1].at : now;
      if (n) assert.ok(plan.cards.get("a").due.getTime() >= at + day);
      assert.ok(
        plan
          .intervals("a", at + day)
          .every((d) => Number.isInteger(d) && d >= 1),
      );
    }
  }
});
