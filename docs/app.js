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
  return deck.cards.concat(state.added);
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
function render() {
  current = null;
  shown = false;
  nav.forEach((b, i) => b.classList.toggle("on", i === page));
  $("h1").textContent = [
    "Daily practice",
    "Word library",
    "Your progress",
    "Sources",
  ][page];
  $("#scope").textContent =
    (DATA.instance === "demo" ? "Demo" : "Personal") +
    "  /  " +
    deck.name +
    " → " +
    deck.translation.toUpperCase();
  if (page === 3) return sourcePage();
  const cards = all(),
    sources = [...new Set(cards.map((c) => c.source))];
  const last = new Map(state.reviews.map((r) => [r.id, r]));
  const pool = cards.filter((c) => !source || c.source === source);
  const selector = `<label>Source<select id="source"><option value="">All sources</option>${options(sources, source)}</select></label>`;
  const due = (c) => (last.get(c.id)?.due || 0) <= Date.now();
  if (page === 0) {
    const queue = pool
      .filter((c) => extra || due(c))
      .sort(
        (a, b) =>
          Number(last.has(b.id)) - Number(last.has(a.id)) ||
          rank(a.id) - rank(b.id),
      );
    screenBox.innerHTML = `<div class="tools"><label>Mode<select id="mode">${options(modes, mode)}</select></label>${selector}<span>${extra ? "Extra review" : queue.length + " due"} · ${pool.length} words</span></div><section class="panel"><div class="art"><b></b></div><div class="face" aria-live="polite"></div></section><div class="foot"><span><kbd>Space</kbd> Reveal</span><span><kbd>1</kbd> – <kbd>4</kbd> Rate recall</span></div>`;
    $("#mode").onchange = (e) => {
      mode = e.target.value;
      render();
    };
    current = queue[0];
    $(".art b").textContent = current?.origin || current?.source || deck.name;
    if (current) face();
    else {
      $(".face").innerHTML =
        '<h2>All caught up</h2><p>No more cards due in this selection.</p><button class="primary">Review one more</button>';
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
    const rows = [
      ["Words in library", cards.length],
      ["Words reviewed", cards.filter((c) => last.has(c.id)).length],
      ["Due now, including new", cards.filter(due).length],
      ["Total reviews", state.reviews.length],
      ["Rated Again", state.reviews.filter((r) => r.score === 0).length],
    ];
    screenBox.innerHTML =
      '<section class="panel">' +
      rows
        .map(([t, v]) => `<div class="row">${t}<strong>${v}</strong></div>`)
        .join("") +
      "</section><p>All modes share a word’s schedule. Reviews are saved locally and sync when connected. Use Manage data to keep a backup.</p>";
  }
  if ($("#source"))
    $("#source").onchange = (e) => {
      source = e.target.value;
      extra = false;
      render();
    };
}
function intervals() {
  const previous =
    state.reviews.findLast((r) => r.id === current.id)?.days || 0;
  return [
    1 / 144,
    Math.max(1, Math.round(previous * 1.2)),
    Math.max(2, Math.round(previous * 2)),
    Math.max(4, Math.round(previous * 3)),
  ];
}
function face() {
  const c = current,
    type = modes.indexOf(mode);
  const target = c.target || c.word;
  const gap = c.example.replace(target, "_____");
  const prompt = [
    c.word,
    c.meaning,
    gap === c.example ? c.meaning : gap,
    "Listen and recall",
  ][type];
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
    ? `<small>Answer</small><h2 class="word">${esc(c.word)}</h2>${esc(c.reading || "")} ${audio}<h2>${esc(c.meaning)}</h2><p>${esc(c.example)}<br>${esc(c.gloss || "")} ${context}</p><div class="ratings">${intervals()
        .map(
          (d, i) =>
            `<button data-score="${i}">${["Again", "Hard", "Good", "Easy"][i]}<span>${i ? d + " day" + (d === 1 ? "" : "s") : "10 min"}</span></button>`,
        )
        .join("")}</div>`
    : `<small>${esc(hint)}</small><h2 class="word">${esc(prompt)}</h2><p>${type === 0 ? esc(c.example) : ""} ${type === 0 || type === 3 ? audio : ""}</p><button class="primary" id="reveal">Show answer →</button>`;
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
          const days = intervals()[i],
            at = Date.now();
          state.reviews.push({
            event: crypto.randomUUID(),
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
              videoPattern.test(v.id) &&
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
      page = i;
      extra = false;
      render();
    }),
);
start();
