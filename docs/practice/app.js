let queueTimer;
"use strict";
const $ = (s) => document.querySelector(s),
  screenBox = $("#screen"),
  lang = $("#lang");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const options = (xs, current) =>
  xs
    .map((x) => `<option ${x === current ? "selected" : ""}>${esc(x)}</option>`)
    .join("");
const nav = [...document.querySelectorAll("nav button")],
  modes = ["Flashcards", "Reverse", "Fill the gap", "Listening"];
let deck,
  key,
  state,
  page = 0,
  mode = modes[0],
  source = "",
  current,
  shown = false,
  extra = false;
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    alert("Storage unavailable. Save a backup before leaving.");
  }
}
// Keep a random order for this session, even when changing modes.
const ranks = new Map();
function rank(id) {
  if (!ranks.has(id)) ranks.set(id, Math.random());
  return ranks.get(id);
}
function start() {
  ranks.clear();
  mode = modes[0];
  deck = DATA.decks[lang.selectedIndex];
  key = ["wayword-v1", DATA.instance, deck.language, deck.translation].join(
    "/",
  );
  state = { reviews: [], added: [] };
  try {
    state = JSON.parse(localStorage.getItem(key)) || state;
  } catch {}
  source = "";
  extra = false;
  page = 0;
  render();
  window.syncNow?.();
}
function all() {
  return deck.cards.concat(state.added.filter((c) => !c.archived));
}
function speak(word) {
  if (!window.speechSynthesis)
    return alert("Speech is unavailable in this browser.");
  const u = new SpeechSynthesisUtterance(word);
  u.lang = deck.language;
  u.onerror = () =>
    alert("Playback failed. Check the installed voices for this language.");
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
let wake, cachedPlan;
function plan(now = Date.now()) {
  // Both sync and restore replace the log. Local ratings append to it.
  const day = Math.floor(now / StudyFSRS.day);
  const { reviews, settings } = state;
  if (
    cachedPlan?.reviews !== reviews ||
    cachedPlan.count !== reviews.length ||
    cachedPlan.settings !== settings ||
    cachedPlan.mode !== mode ||
    cachedPlan.day !== day
  ) {
    cachedPlan = {
      reviews,
      count: reviews.length,
      settings,
      mode,
      day,
      value: StudyFSRS.schedule(reviews, modes.indexOf(mode), settings, now),
    };
  }
  return cachedPlan.value;
}
function render(job) {
  clearTimeout(wake);
  clearInterval(queueTimer);
  current = null;
  shown = false;
  nav.forEach((b, i) => b.classList.toggle("on", i === page));
  $("h1").textContent = [
    "Daily practice",
    "Word library",
    "Your progress",
    "Sources",
    "Word inbox",
    "Task queue",
  ][page];
  $("#scope").textContent =
    (DATA.instance === "demo" ? "Demo" : "Personal") +
    "  /  " +
    deck.name +
    " → " +
    deck.translation.toUpperCase();
  if (page === 5) return queuePage();
  if (page === 4) return reviewPage(job?.id ? job : null);
  if (page === 3) {
    return intakePage();
  }
  const cards = all(),
    sources = [...new Set(cards.map((c) => c.source))];
  const now = Date.now(),
    schedule = page === 1 ? null : plan(now),
    last = schedule?.cards;
  const pool = cards.filter((c) => !source || c.source === source);
  const selector = `<label>Source<select id="source"><option value="">All sources</option>${options(sources, source)}</select></label>`;
  const due = (c) => last.get(c.id)?.due <= now;
  const modeSelect =
    '<label>Mode<select id="mode">' +
    options(modes, mode) +
    "</select></label>";
  if (page === 0) {
    const reviews = pool
      .filter(due)
      .sort(
        (a, b) =>
          last.get(a.id).due - last.get(b.id).due || rank(a.id) - rank(b.id),
      );
    const seen = new Set(state.reviews.map((r) => r.id));
    const fresh = pool
      .filter((c) => !last.has(c.id))
      .sort(
        (a, b) =>
          Number(seen.has(a.id)) - Number(seen.has(b.id)) ||
          rank(a.id) - rank(b.id),
      );
    const available = Math.min(fresh.length, schedule.remaining);
    const queue = extra
      ? fresh.length
        ? fresh
        : [...pool].sort((a, b) => rank(a.id) - rank(b.id))
      : fresh.slice(0, available).concat(reviews);
    screenBox.innerHTML = `<div class="tools">${modeSelect}${selector}<span>${extra ? "Extra review" : available + " new · " + reviews.length + " due"} · ${pool.length} words</span></div><section class="panel"><div class="art"><b></b></div><div class="face" aria-live="polite"></div></section><div class="foot"><span><kbd>Space</kbd> Reveal</span><span><kbd>1</kbd> – <kbd>4</kbd> Rate recall</span></div>`;
    $("#mode").onchange = (e) => {
      mode = e.target.value;
      extra = false;
      render();
    };
    current = queue[0];
    $(".art b").textContent = current?.origin || current?.source || deck.name;
    if (current) face();
    else if (!cards.length && !DATA.staticDemo) {
      $(".face").innerHTML =
        '<h2>Start your library</h2><p>Import words, marked sentences or a list with translations. You can also add a card by hand.</p><button class="primary" id="firstImport">Import vocabulary</button> <button id="firstCard">Add one card</button>';
      $("#firstImport").onclick = () => nav[3].click();
      $("#firstCard").onclick = () => {
        nav[1].click();
        $("#new").click();
      };
    } else {
      const next = pool.reduce(
        (t, c) => Math.min(t, last.get(c.id)?.due.getTime() ?? Infinity),
        Infinity,
      );
      const reset = (Math.floor(now / StudyFSRS.day) + 1) * StudyFSRS.day;
      const refresh = Math.min(next, reset);
      wake = setTimeout(
        () => render(),
        Math.max(100, refresh - Date.now() + 100),
      );
      $(".face").innerHTML =
        `<h2>All caught up</h2><p>${fresh.length ? "Daily new card limit reached. " : ""}${isFinite(next) ? "Next review " + new Date(next).toLocaleString() + "." : "No reviews scheduled."}</p>${pool.length ? '<button class="primary">Review one more</button>' : ""}`;
      if (!pool.length) return;
      $(".primary").onclick = () => {
        extra = true;
        render();
      };
    }
  } else if (page === 1) {
    screenBox.innerHTML = `<div class="tools"><input type="search" placeholder="Search words or examples" aria-label="Search words">${selector}<button id="new">+ Add word</button></div><div id="editor"></div><div id="list" class="panel"></div>`;
    const list = () => {
      const q = $("input[type=search]").value.toLowerCase();
      const items = pool.filter((c) =>
        Object.values(c).join(" ").toLowerCase().includes(q),
      );
      $("#list").innerHTML =
        items
          .map(
            (c, i) =>
              `<div class="row"><div><small>${esc(c.source)}${c.origin ? " · " + esc(c.origin) : ""}</small><h3>${esc(c.word)} · ${esc(c.meaning)}</h3><p>${esc(c.example)} ${esc(c.gloss || "")}</p></div><button data-index="${i}">Listen</button></div>`,
          )
          .join("") || '<div class="face">No matches</div>';
      $("#list").onclick = (e) => {
        if (e.target.dataset.index) speak(items[e.target.dataset.index].word);
      };
    };
    $("input[type=search]").oninput = list;
    list();
    $("#new").onclick = () => {
      $("#editor").innerHTML =
        '<form class="panel" id="add"><input required name="word" placeholder="Word or expression"><input required name="meaning" placeholder="Meaning"><input required name="example" placeholder="Example sentence"><input name="source" placeholder="Source (optional)"><button class="primary">Save word</button><button type="button" id="cancel">Cancel</button></form>';
      $("#cancel").onclick = render;
      $("#add").onsubmit = (e) => {
        e.preventDefault();
        const c = Object.fromEntries(new FormData(e.target));
        c.id = "local-" + crypto.randomUUID();
        c.source = c.source.trim() || "My words";
        if (Object.values(c).some((s) => !s.trim()))
          return alert("Fill in the word, meaning and example.");
        if (cards.some((x) => x.word === c.word && x.meaning === c.meaning))
          return alert("This word and meaning already exist.");
        state.added.push(c);
        window.syncNow?.();
        source = "";
        save();
        render();
      };
    };
  } else {
    const prefs = state.settings ?? StudyFSRS.defaults;
    const forecast = Array(7).fill(0);
    for (const c of cards) {
      const index = Math.ceil((last.get(c.id)?.due - now) / StudyFSRS.day) - 1;
      if (index >= 0 && index < 7) forecast[index]++;
    }
    const rows = [
      ["Words in library", cards.length],
      ["Reviewed in this mode", cards.filter((c) => last.has(c.id)).length],
      ["Due now", cards.filter(due).length],
      ["Due in the next 24 hours", forecast[0]],
      [
        "New cards remaining today",
        Math.min(
          schedule.remaining,
          cards.filter((c) => !last.has(c.id)).length,
        ),
      ],
      ["Total reviews across all modes", state.reviews.length],
      [
        "Rated Again across all modes",
        state.reviews.filter((r) => r.score === 0).length,
      ],
    ];
    screenBox.innerHTML = `<div class="tools">${modeSelect}<span>FSRS · ${prefs.retention}% target retention</span></div>
<section class="panel">${rows.map(([t, v]) => `<div class="row">${t}<strong>${v}</strong></div>`).join("")}</section>
<h3>Scheduled reviews · next 7 days</h3>
<section class="panel forecast">${forecast.map((n, i) => `<div>Day ${i + 1}<strong>${n}</strong></div>`).join("")}</section>
<p>Day 1 covers the next 24 hours. Earlier reviews count in every mode. New ratings update only the selected mode.</p>
<h3>FSRS settings</h3>
<form id="preferences" class="tools">
<label>Target retention (%)<input required type="number" min="70" max="97" name="retention" value="${prefs.retention}"></label>
<label>New cards per mode per day<input required type="number" min="0" max="500" name="daily" value="${prefs.daily}"></label>
<button class="primary">Save settings</button></form>
<p>Each rating schedules the next review in this mode at least 24 hours later. Higher retention shortens longer intervals. ${DATA.staticDemo ? "This demo saves progress in this browser." : "Settings sync across devices."} Daily limits reset at midnight UTC.</p>`;
    $("#mode").onchange = (e) => {
      mode = e.target.value;
      render();
    };
    $("#preferences").onsubmit = (e) => {
      e.preventDefault();
      const values = new FormData(e.target);
      state.settings = {
        retention: Number(values.get("retention")),
        daily: Number(values.get("daily")),
        updated: Math.max(Date.now(), prefs.updated + 1),
      };
      save();
      render();
      window.syncNow?.();
    };
  }
  if ($("#source"))
    $("#source").onchange = (e) => {
      source = e.target.value;
      extra = false;
      render();
    };
}
function intervals(at = Date.now()) {
  return plan(at).intervals(current.id, at);
}
function locate(c) {
  const { example, offset, target, word } = c;
  if (
    target &&
    Number.isInteger(offset) &&
    offset >= 0 &&
    example.startsWith(target, offset)
  )
    return [offset, offset + target.length];
  if (/^(ja|zh|th)(-|$)/.test(deck.language)) {
    const term = target || word;
    const start = example.indexOf(term);
    if (start >= 0) return [start, start + term.length];
  }
  const fold = (s) =>
    s
      .toLowerCase()
      .replace(/[’ʼ]/g, "'")
      .replace(/\u0301/g, "");
  const tokens = (s) => [...s.matchAll(/[\p{L}\p{M}\p{N}'’ʼ-]+/gu)];
  const parts = tokens(example);
  const variants = word
    .replace(/\([^)]*\)/g, "")
    .split(/[/(),;]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const key of [target, ...variants]) {
    if (!key) continue;
    const terms = tokens(key).map((m) => fold(m[0]));
    if (!terms.length) continue;
    const i = parts.findIndex((_, i) =>
      terms.every((t, j) => parts[i + j] && fold(parts[i + j][0]) === t),
    );
    if (i >= 0) {
      const last = parts[i + terms.length - 1];
      return [parts[i].index, last.index + last[0].length];
    }
  }
}
function face() {
  const c = current,
    type = modes.indexOf(mode);
  const range = locate(c);
  const [start, end] = range || [0, 0];
  const example = range
    ? esc(c.example.slice(0, start)) +
      "<mark>" +
      esc(c.example.slice(start, end)) +
      "</mark>" +
      esc(c.example.slice(end))
    : esc(c.example);
  const gap = range
    ? c.example.slice(0, start) + "_____" + c.example.slice(end)
    : c.meaning;
  const sentence =
    '<span class="sentence" lang="' +
    deck.language +
    '">' +
    example +
    "</span>";
  const prompt = [c.word, c.meaning, gap, "Listen and recall"][type];
  const hint = [
    "What does this mean?",
    "Say it in " + deck.name,
    "Recall the missing word",
    "Play the word, then recall its meaning",
  ][type];
  const audio = '<button class="listen">Listen</button>';
  const context =
    c.source.startsWith("youtube:") && /^youtube:[\w-]{11}$/.test(c.source)
      ? `<a href="https://youtu.be/${c.source.slice(8)}${Number.isInteger(c.seconds) ? "?t=" + c.seconds : ""}" target="_blank" rel="noreferrer">Watch source</a>`
      : "";
  $(".face").innerHTML = shown
    ? `<small>Answer</small><h2 class="word">${esc(c.word)}</h2>${esc(c.reading || "")} ${audio}<h2>${esc(c.meaning)}</h2><p>${sentence}<span class="gloss">${esc(c.gloss || "")}</span> ${context}</p><div class="ratings">${intervals()
        .map(
          (d, i) =>
            `<button data-score="${i}">${["Again", "Hard", "Good", "Easy"][i]}<span>${StudyFSRS.label(d)}</span></button>`,
        )
        .join("")}</div>`
    : `<small>${esc(hint)}</small><h2 class="word${type === 2 && range ? " gap" : ""}">${esc(prompt)}</h2><p>${type === 0 ? sentence : ""} ${type === 0 || type === 3 ? audio : ""}</p><button class="primary" id="reveal">Show answer →</button>`;
  if ($(".listen")) $(".listen").onclick = () => speak(c.word);
  if (!shown)
    $("#reveal").onclick = () => {
      shown = true;
      face();
    };
  else
    document.querySelectorAll("[data-score]").forEach(
      (b, i) =>
        (b.onclick = () => {
          const at = Date.now(),
            days = intervals(at)[i];
          state.reviews.push({
            event: "fsrs1-" + type + "-" + crypto.randomUUID(),
            id: c.id,
            days,
            at,
            due: at + days * 86400000,
            score: i,
          });
          ranks.delete(c.id);
          extra = false;
          save();
          render();
          window.syncNow?.();
        }),
    );
}
document.onkeydown = (e) => {
  if (
    !current ||
    $("dialog").open ||
    e.repeat ||
    e.target.matches("input,select,button,textarea,summary")
  )
    return;
  if (e.code === "Space" && !shown) {
    e.preventDefault();
    $("#reveal").click();
  }
  if (shown && /^[1-4]$/.test(e.key))
    document.querySelectorAll("[data-score]")[+e.key - 1].click();
};
function download(name, data) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([data], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
$("#manage").onclick = () => {
  $("#message").textContent = "";
  $("dialog").showModal();
};
$("#backup").onclick = () =>
  download(deck.language + "-progress.json", JSON.stringify({ key, state }));
$("#restore").onclick = () => $("#file").click();
$("#file").onchange = async (e) => {
  try {
    const f = JSON.parse(await e.target.files[0].text()),
      s = f.state;
    if (
      f.key !== key ||
      (s.videos !== undefined &&
        (!Array.isArray(s.videos) ||
          !s.videos.every(
            (v) =>
              typeof v?.id === "string" &&
              /^[A-Za-z0-9_-]{11}$/.test(v.id) &&
              typeof v.title === "string" &&
              typeof v.channel === "string",
          ))) ||
      !Array.isArray(s.added) ||
      !Array.isArray(s.reviews) ||
      !s.added.every(
        (c) =>
          typeof c.example === "string" &&
          ["id", "word", "meaning", "source"].every(
            (k) => typeof c[k] === "string" && c[k],
          ),
      ) ||
      !s.reviews.every(
        (r) =>
          typeof r.id === "string" &&
          Number.isSafeInteger(r.at) &&
          (!r.event || typeof r.event === "string") &&
          Number.isFinite(r.days) &&
          Number.isFinite(r.due) &&
          [0, 1, 2, 3].includes(r.score),
      )
    )
      throw Error();
    if (
      confirm(
        "Replace local reviews and added words for " +
          deck.name +
          " with this backup? Connected devices will merge cloud words and reviews.",
      )
    ) {
      state = {
        added: s.added.map(({ cardSeq, ...card }) => card),
        videos: s.videos || [],
        settings: StudyFSRS.validSettings(s.settings)
          ? s.settings
          : state.settings,
        reviews: s.reviews.map(({ id, days, at, due, score, event }) => ({
          id,
          days,
          at,
          due,
          score,
          event,
        })),
      };
      window.syncNow?.();
      save();
      source = "";
      render();
      $("dialog").close();
    }
  } catch {
    $("#message").textContent =
      "Choose a valid backup for this collection and language.";
  }
  e.target.value = "";
};
$("#anki").onclick = () =>
  download(
    deck.language + ".tsv",
    "#separator:tab\n#html:false\n" +
      all()
        .map((c) =>
          [c.id, c.word, c.meaning, c.example, c.gloss, c.source]
            .map((x) => String(x || "").replace(/[\t\r\n]/g, " "))
            .join("\t"),
        )
        .join("\n"),
  );
lang.innerHTML = options(DATA.decks.map((d) => d.name));
lang.onchange = start;
nav.forEach(
  (b, i) =>
    (b.onclick = () => {
      if (
        i === 5 ||
        (i !== 4 && /view=(spelling|judgment|recheck)/.test(location.search)) ||
        location.search.includes("view=queue") ||
        (i !== 3 && location.search.includes("source="))
      )
        history.replaceState(
          null,
          "",
          location.pathname + (i === 5 ? "?view=queue" : ""),
        );
      page = i;
      extra = false;
      render();
    }),
);
start();
if (
  !DATA.staticDemo &&
  ["reverso", "words", "unstructured", "sentences"].includes(
    new URLSearchParams(location.search).get("source"),
  )
)
  nav[3].click();

if (
  !DATA.staticDemo &&
  new URLSearchParams(location.search).get("view") === "queue"
)
  nav[5].click();

if (
  !DATA.staticDemo &&
  ["spelling", "judgment", "recheck"].includes(
    new URLSearchParams(location.search).get("view"),
  )
)
  window.addEventListener("DOMContentLoaded", () => nav[4].click(), {
    once: true,
  });
