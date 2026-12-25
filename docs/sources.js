"use strict";

// The standard Reverso Anki model exports tab-separated fields. Anki quotes
// fields containing line breaks and doubles literal quote characters.
function noteRows(text, separator) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && quoted && text[i + 1] === '"') {
      field += '"';
      i++;
    } else if (c === '"' && (quoted || !field)) quoted = !quoted;
    else if (!quoted && (c === separator || c === "\n")) {
      row.push(field);
      field = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted) throw Error("Unclosed quotation in the notes file.");
  if (field || row.length) rows.push([...row, field]);
  return rows;
}
function mapNotes(raw, preview, done) {
  const text = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trimEnd();
  let rows,
    header = false,
    fields,
    skip = [];
  if (/^[\[{]/.test(text.trimStart())) {
    const obj = JSON.parse(text);
    const notes = Array.isArray(obj)
      ? obj
      : obj.notes ||
        obj.entries ||
        obj.favorites ||
        obj.history ||
        obj.cards ||
        obj.items;
    if (!Array.isArray(notes)) throw Error("Choose a JSON array of notes.");
    fields = [...new Set(notes.flatMap((n) => Object.keys(n || {})))];
    rows = notes.map((n) =>
      fields.map((k) =>
        Array.isArray(n[k]) ? n[k].join(", ") : String(n[k] ?? ""),
      ),
    );
  } else {
    const headers = text.match(/^(?:#[a-z ]+:[^\n]*\n)*/i)[0],
      body = text.slice(headers.length);
    const first = body.split("\n")[0];
    const separator = first.includes("\t")
      ? "\t"
      : first.includes(";")
        ? ";"
        : ",";
    rows = noteRows(body, separator);
    fields = headers.match(/^#columns:(.+)$/im)?.[1]?.split(separator);
    skip = [
      ...headers.matchAll(/^#(?:guid|notetype|deck|tags) column:(\d+)/gim),
    ].map((m) => Number(m[1]) - 1);
    header =
      !fields &&
      rows[0]?.some((x) =>
        /^(srctext|word|translation|meaning|term|sourceText|front|ukrainian)$/i.test(
          x.trim(),
        ),
      );
  }
  if (!rows.length || rows[0].length < 2)
    throw Error("Choose a table with at least two columns.");
  const clean = (x) =>
    String(x || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();
  const norm = (x) => clean(x).toLowerCase().split(/[-_]/)[0];
  const keys = (fields || rows[0]).map((x) => clean(x).toLowerCase());
  const regular = keys.map((_, i) => i).filter((i) => !skip.includes(i));
  const standard =
    !fields &&
    !header &&
    regular.length >= 5 &&
    /^[a-z]{2}$/i.test(rows[0][regular[3]]) &&
    /^[a-z]{2}$/i.test(rows[0][regular[4]]);
  const mappings = [
    ["Word", "srctext|word|term|sourcetext|front|ukrainian", regular[0]],
    [
      "Meaning",
      "translation|meaning|trgtext|back|english|targettext",
      regular[1],
    ],
    ["Example", "context|example|sentence|srccontext", regular[2]],
    [
      "From language",
      "srclang|sourcelanguage|source_lang",
      standard ? regular[3] : -1,
    ],
    [
      "To language",
      "trglang|targetlanguage|target_lang",
      standard ? regular[4] : -1,
    ],
  ];
  preview.innerHTML = `<form id="add" class="panel source-panel"><h3>Match your Reverso fields</h3><div>Choose the ${esc(deck.name)} word and its ${esc(deck.translation)} meaning. Without language fields all rows are assumed to match.</div>
  ${mappings
    .map(([name, pattern, fallback], j) => {
      const i = keys.findIndex((x) => pattern.split("|").includes(x)),
        selected = i < 0 ? (fallback ?? -1) : i;
      return `<label>${name} <select class="mapping">${j >= 2 ? '<option value="-1">None</option>' : ""}${keys.map((_, k) => `<option value="${k}" ${k === selected ? "selected" : ""}>${k + 1} · ${esc(clean((fields || rows[0])[k]).slice(0, 40))}</option>`).join("")}</select></label>`;
    })
    .join("")}
  ${fields ? "" : `<label><input id="skip" type="checkbox" ${header ? "checked" : ""}> Skip first row (headers)</label>`}
  <button>Preview words</button><button type="button" id="discard">Cancel</button><div id="issue"></div></form>`;
  $("#discard").onclick = () => preview.replaceChildren();
  $("#add").onsubmit = (e) => {
    e.preventDefault();
    const [w, m, x, f, t] = [...preview.querySelectorAll(".mapping")].map((s) =>
      Number(s.value),
    );
    if (w === m)
      return ($("#issue").textContent =
        "Choose different columns for word and meaning.");
    const cards = [];
    let skipped = 0;
    for (const row of rows.slice($("#skip")?.checked ? 1 : 0)) {
      let word = clean(row[w]),
        meaning = clean(row[m]);
      const from = norm(row[f]),
        to = norm(row[t]),
        context = clean(row[x]);
      const reverse = from === deck.translation && to === deck.language;
      if (
        !word ||
        !meaning ||
        (!reverse &&
          ((f >= 0 && from !== deck.language) ||
            (t >= 0 && to !== deck.translation)))
      ) {
        skipped++;
        continue;
      }
      if (reverse) [word, meaning] = [meaning, word];
      cards.push({
        word,
        meaning,
        example: reverse ? "" : context,
        gloss: reverse ? context : "",
        source: "Reverso",
      });
    }
    done({ cards, skipped });
  };
}
const videoPattern = /^[A-Za-z0-9_-]{11}$/;
function inventory(text, language) {
  const data = JSON.parse(text);
  if (data.language && data.language !== language)
    throw Error("Choose an inventory for the current study language.");
  if (!Array.isArray(data.videos))
    throw Error("Expected a youtube3 or collector videos array.");
  const found = new Map();
  for (const v of data.videos) {
    if (
      typeof v?.video_id !== "string" ||
      !videoPattern.test(v.video_id) ||
      v.learning === false
    )
      continue;
    found.set(v.video_id, {
      id: v.video_id,
      title: String(v.title || v.video_id),
      channel: String(v.channel_title || ""),
    });
  }
  return [...found.values()];
}
function captions(text) {
  const cues = [];
  for (const block of text.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n"),
      i = lines.findIndex((l) => l.includes("-->"));
    const match = lines[i]
      ?.trim()
      .match(/^(?:(\d+):)?(\d{2}):(\d{2})[.,]\d+\s+-->/);
    if (!match) continue;
    const sentence = lines
      .slice(i + 1)
      .join(" ")
      .replace(/<[^>]*>/g, "")
      .trim();
    if (sentence)
      cues.push({
        seconds:
          Number(match[1] || 0) * 3600 +
          Number(match[2]) * 60 +
          Number(match[3]),
        sentence,
      });
  }
  return cues;
}
function sameNote(c) {
  return [c.word, c.meaning]
    .map((s) => s.trim().normalize().toLowerCase())
    .join("\t");
}
function sourcePage() {
  const existing = all(),
    videoMap = new Map((state.videos || []).map((v) => [v.id, v]));
  for (const c of existing) {
    const id = c.source.slice(8);
    if (
      c.source.startsWith("youtube:") &&
      videoPattern.test(id) &&
      !videoMap.has(id)
    )
      videoMap.set(id, { id, title: id, channel: "Archive" });
  }
  const videos = [...videoMap.values()];
  const count = (s) => existing.filter((c) => c.source === s).length;
  const practice = (s) => {
    source = s;
    extra = false;
    page = 0;
    render();
  };
  screenBox.innerHTML = `<p>Preview imports before adding them. Files stay on this device. Save a backup to move imported cards and video lists.</p>
 <div class="panel source-panel">
 <h2>Reverso</h2><p>Choose a CSV, TSV, JSON or Anki notes file. Match your columns and review the words before saving.</p>
 <button id="notes">Choose vocabulary file</button> <button id="revPractice" ${count("Reverso") ? "" : "disabled"}>Practice Reverso · ${count("Reverso")}</button>
 </div>
 <div class="panel source-panel"><h2>YouTube</h2><p>Load liked.json from youtube3 or videos.json from vocabulary_collector. Choose a video to practice or add a word from its subtitles.</p>
 <button id="likes">Choose video list</button> <input type="search" id="findVideo" placeholder="Find a video or channel" aria-label="Find a video or channel"></div>
 <div id="preview" aria-live="polite"></div><div class="panel" id="videos"></div>`;
  const preview = $("#preview");
  function loadFile(accept, process) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = async () => {
      try {
        const file = input.files[0];
        if (!file) return;
        const text = await file.text();
        if (preview.isConnected) process(text);
      } catch (e) {
        preview.textContent =
          e instanceof SyntaxError ? "Invalid JSON file." : e.message;
      }
    };
    input.click();
  }
  function choose(items, title, label, commit, checked) {
    preview.innerHTML = `<section class="panel source-panel"><h3>${esc(title)}</h3>${
      items.length
        ? `<label><input id="toggle" type="checkbox" ${checked ? "checked" : ""}> Select all</label>
  <div class="choices">${items.map((item, i) => `<label><input type="checkbox" value="${i}" ${checked ? "checked" : ""}> ${esc(label(item))}</label>`).join("")}</div><button id="apply">Add selected</button>`
        : ""
    } <button id="discard">Cancel</button></section>`;
    preview.scrollIntoView({ block: "nearest" });
    $("#discard").onclick = () => preview.replaceChildren();
    if (!items.length) return;
    $("#toggle").onchange = (e) =>
      preview
        .querySelectorAll(".choices input")
        .forEach((i) => (i.checked = e.target.checked));
    $("#apply").onclick = () => {
      const chosen = [
        ...preview.querySelectorAll(".choices input:checked"),
      ].map((el) => items[el.value]);
      if (!chosen.length) return;
      commit(chosen);
      save();
      render();
    };
  }
  $("#revPractice").onclick = () => practice("Reverso");
  $("#notes").onclick = () =>
    loadFile(".txt,.tsv,.csv,.json", (text) =>
      mapNotes(text, preview, ({ cards, skipped }) => {
        const seen = new Set(existing.map(sameNote));
        const unique = cards.filter((c) => {
          const k = sameNote(c);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        choose(
          unique,
          `${unique.length} new · ${cards.length - unique.length} duplicates · ${skipped} skipped (check language or fields)`,
          (c) => c.word + " — " + c.meaning + " · " + c.example,
          (chosen) => {
            state.added.push(
              ...chosen.map((c) => ({
                ...c,
                id: "local-" + crypto.randomUUID(),
              })),
            );
          },
          true,
        );
      }),
    );
  $("#likes").onclick = () =>
    loadFile(".json", (text) => {
      const rows = inventory(text, deck.language);
      choose(
        rows,
        `${rows.length} videos · choose learning material only`,
        (v) => v.title + " · " + v.channel,
        (chosen) => {
          const map = new Map((state.videos || []).map((v) => [v.id, v]));
          for (const v of chosen) map.set(v.id, v);
          state.videos = [...map.values()];
        },
        false,
      );
    });
  function subtitles(v) {
    loadFile(".srt,.vtt", (text) => {
      const cues = captions(text);
      if (!cues.length) throw Error("No timed captions in this file.");
      preview.innerHTML = `<form id="add" class="panel"><h3>${esc(v.title)}</h3>
       <input id="filterCue" placeholder="Search subtitles" aria-label="Search subtitles">
       <select id="cue" aria-label="Choose a sentence"></select><div id="sentence"></div>
       <input name="word" required placeholder="Dictionary form"><input name="meaning" required placeholder="Meaning">
       <input name="target" placeholder="Form in sentence (optional)"><button>Add word</button><button type="button" id="discard">Cancel</button><div role="status" id="result"></div></form>`;
      const cue = $("#cue");
      function update() {
        $("#sentence").textContent = cues[cue.value]?.sentence || "No matches";
      }
      function filter() {
        cue.innerHTML = cues
          .map((c, i) =>
            c.sentence
              .toLowerCase()
              .includes($("#filterCue").value.toLowerCase())
              ? `<option value="${i}">${c.seconds}s · ${esc(c.sentence)}</option>`
              : "",
          )
          .join("");
        update();
      }
      $("#filterCue").oninput = filter;
      cue.onchange = update;
      filter();
      $("#discard").onclick = () => preview.replaceChildren();
      $("#add").onsubmit = (e) => {
        e.preventDefault();
        const c = Object.fromEntries(new FormData(e.target)),
          line = cues[cue.value];
        if (!line || !c.word.trim() || !c.meaning.trim()) return;
        if (c.target && !line.sentence.includes(c.target))
          return ($("#result").textContent =
            "The target form must appear in this sentence.");
        const src = "youtube:" + v.id;
        if (
          existing.some((x) => x.source === src && sameNote(x) === sameNote(c))
        )
          return ($("#result").textContent = "Already added from this video.");
        state.added.push({
          ...c,
          id: "local-" + crypto.randomUUID(),
          source: src,
          example: line.sentence,
          seconds: line.seconds,
        });
        save();
        render();
      };
      preview.scrollIntoView({ block: "start" });
    });
  }
  function draw() {
    const q = $("#findVideo").value.toLowerCase();
    const matches = videos.filter((v) =>
      [v.id, v.title, v.channel].join(" ").toLowerCase().includes(q),
    );
    $("#videos").innerHTML =
      matches
        .map((v, i) => {
          const n = count("youtube:" + v.id);
          return `<div class="row"><div><a target="_blank" rel="noreferrer" href="https://youtu.be/${v.id}">${esc(v.title)}</a><p>${esc(v.channel)} · ${n} words</p></div><div><button data-video="${i}" ${n ? "" : "disabled"}>Practice</button> <button data-sub="${i}">Subtitles</button></div></div>`;
        })
        .join("") || "<p>No matching videos.</p>";
    $("#videos").onclick = (e) => {
      const d = e.target.dataset;
      if (d.video !== undefined) practice("youtube:" + matches[d.video].id);
      if (d.sub !== undefined) subtitles(matches[d.sub]);
    };
  }
  $("#findVideo").oninput = draw;
  draw();
}
