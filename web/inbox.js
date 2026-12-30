"use strict";
function processingHint() {
  if (location.hostname === "127.0.0.1")
    return "Local queue. Without a model, fill missing translations in Inbox.";
  return (
    "GitHub Actions checks hourly. " +
    (DATA.repository
      ? `<a target="_blank" rel="noreferrer" href="https://github.com/${esc(DATA.repository)}/actions/workflows/process.yml">Run workflow ↗</a>`
      : "")
  );
}

async function requestInbox(action, fields = {}) {
  const token = localStorage.getItem(
    "wayword-token/" + location.origin + "/reviews",
  );
  if (!token)
    throw Error("Sign in under Manage data to open your private inbox.");
  const res = await fetch("/inbox", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, ...fields }),
    redirect: "error",
    cache: "no-store",
  });
  if (res.status === 409 && (await res.json().catch(() => ({})))?.duplicate)
    throw Error("Already in practice. No card added.");
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "Sign in again under Manage data."
        : res.status === 409
          ? "Decision already saved. Reload the inbox."
          : "Check the source or word and try again.",
    );
  return res.json();
}
function intakePage() {
  screenBox.innerHTML = `<button id="showTasks">View task queue →</button><form class="panel intake">
 <fieldset id="kind"><legend>Choose a source</legend>
 <label><input type="radio" name="sourceKind" value="words" checked>Import words</label>
 <label><input type="radio" name="sourceKind" value="sentences">Import sentences</label>
 <label><input type="radio" name="sourceKind" value="unstructured">Import unstructured</label>
 </fieldset>
 <div id="entry"></div>
 <input id="label" placeholder="Title for your history (optional)" aria-label="Source title" maxlength="120">
 <p>${processingHint()} When enabled, the language model receives excerpts from this source. <span id="approvalHint">Only words you accept enter practice.</span></p>
 <button class="primary">Queue source</button><output role="status"></output></form>
 <section class="panel intake"><div class="row"><h2>Recent sources</h2><button id="reloadJobs">Refresh</button></div><div id="jobs"></div><button id="openInbox">Review words →</button></section>`;
  const kind = $(".intake").elements.sourceKind,
    entry = $("#entry"),
    form = $(".intake"),
    status = form.querySelector("output"),
    jobs = $("#jobs");
  $("#showTasks").onclick = () => nav[5].click();
  const drafts = new Map();
  const sourceParam = new URLSearchParams(location.search).get("source");
  if (sourceParam === "reverso") kind.value = "unstructured";
  else if (["words", "sentences", "unstructured"].includes(sourceParam))
    kind.value = sourceParam;
  function previewEntries(text) {
    if (kind.value === "words") return markedSentences.words(text);
    if (kind.value === "sentences") return markedSentences(text);
    const rows = mixedRecords(text, markedSentences, deck.language);
    if (!rows.length) throw Error("Paste words or sentences.");
    return rows;
  }
  function field() {
    if (entry.firstElementChild)
      drafts.set(entry.dataset.source, entry.querySelector("#raw").value);
    entry.dataset.source = kind.value;
    const mixed = kind.value === "unstructured";
    form.querySelector("button").textContent = mixed
      ? "Send to Inbox"
      : "Translate and add to practice";
    $("#approvalHint").textContent = mixed
      ? "Review these entries in the Inbox before adding them to practice."
      : "Translated words go straight into practice. Missing translations stay pending.";
    const instructions = {
      words:
        "One word or phrase per line. We’ll generate English meanings and example sentences.",
      sentences:
        "One sentence per line. Put ** around each word or phrase you want to practise.",
      unstructured:
        "Paste Reverso blocks (word, English meaning, then example on separate lines). Leave a blank line between entries. You can also paste word — meaning pairs or **marked** lines.",
    };
    const [word, meaning, line] = DATA.examples;
    const sample = {
      words: word,
      sentences: line,
      unstructured: word + "\n" + meaning + "\n" + line.replaceAll("**", ""),
    };
    entry.innerHTML = `${mixed ? '<label>Load a text, TSV or CSV file<input id="upload" type="file" accept=".txt,.tsv,.csv"></label>' : ""}<label for="raw">${instructions[kind.value]}</label>
    <textarea id="raw" required rows="8" maxlength="160000" placeholder="${sample[kind.value]}"></textarea><p id="markedPreview" role="status"></p>`;
    const raw = $("#raw"),
      preview = $("#markedPreview");
    raw.value = drafts.get(kind.value) || "";
    raw.oninput = () => {
      if (!raw.value.trim()) {
        preview.textContent = "";
        return;
      }
      try {
        const words = [
          ...new Map(
            previewEntries(raw.value).map((c) => [wordKey(c.word), c.word]),
          ).values(),
        ];
        preview.textContent =
          words.length +
          " " +
          (words.length === 1 ? "target" : "targets") +
          " · " +
          words.slice(0, 8).join(", ") +
          (words.length > 8 ? "…" : "");
      } catch (e) {
        preview.textContent = e.message;
      }
    };
    raw.oninput();
    if ($("#upload"))
      $("#upload").onchange = async (e) => {
        const el = $("#raw");
        const file = e.target.files[0];
        if (!file) return;
        try {
          el.value = await file.text();
          el.oninput();
        } catch {
          status.textContent = "Unable to open the file. Try pasting the list.";
        }
      };
  }
  $("#kind").onchange = field;
  field();
  async function load() {
    try {
      const { jobs: rows } = await requestInbox("jobs");
      jobs.innerHTML =
        rows
          .map(
            (r, i) =>
              `<div class="row"><div><b>${esc(r.label)}</b><br><small>${esc(r.status)}</small> ${esc(r.note)}</div>${["ready", "failed"].includes(r.status) ? `<button data-index="${i}">Process again</button>` : ""}</div>`,
          )
          .join("") || "No sources queued yet.";
      jobs.onclick = async (e) => {
        const row = rows[e.target.dataset.index];
        if (!row) return;
        try {
          await requestInbox("refresh", { id: row.id });
          await load();
        } catch (e) {
          status.textContent = e.message;
        }
      };
    } catch (e) {
      jobs.textContent = e.message;
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    try {
      let input = $("#raw").value.trim();
      previewEntries($("#raw").value);
      if (!input || input.length > 160000)
        throw Error("Use 1–160,000 characters.");
      const label =
        $("#label").value.trim() ||
        form.querySelector("#kind input:checked").parentElement.textContent +
          " · " +
          input.slice(0, 42);
      await requestInbox("submit", {
        kind: kind.value,
        input,
        label: label.slice(0, 120),
      });
      status.textContent =
        kind.value !== "unstructured"
          ? "Queued. Translated words will sync to practice automatically."
          : "Queued. When processing finishes, open Inbox to review the words.";
      drafts.clear();
      entry.replaceChildren();
      form.reset();
      field();
      if (form.isConnected) {
        nav[5].click();
        window.scrollTo(0, 0);
      }
    } catch (err) {
      status.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  $("#reloadJobs").onclick = load;
  $("#openInbox").onclick = () => nav[4].click();
  load();
}
function correction(c) {
  return (
    c.quality?.word &&
    markedSentences.key(c.quality.word) !== markedSentences.key(c.word)
  );
}
function judgmentPanel(c) {
  const q = c.quality;
  if (!q || q.verdict === "ok") return "";
  const change = correction(c);
  const match = change && c.exact;
  const hasEdit = change || q.meaning || q.example;
  const title = change
    ? "Suggested spelling"
    : hasEdit
      ? "Suggested changes"
      : "More context needed";
  const status = match
    ? match.where === "In practice"
      ? "Already in practice"
      : "Already proposed"
    : "";
  return `<section class="quality uncertain"><b>${title}</b>
 ${change ? `<p lang="${deck.language}"><strong>${esc(q.word)}</strong></p>` : ""}
 ${q.reason ? `<p>${esc(q.reason)}</p>` : ""}
 ${q.meaning ? `<p>${esc(q.meaning)}</p>` : ""}
 ${q.example ? `<p lang="${deck.language}">${esc(q.example)}</p>` : ""}
 ${match ? `<p>${status} · ${esc(match.word)} — ${esc(match.meaning)}. If this is the word you meant, reject the typo.</p>` : hasEdit ? '<button data-choice="use">Use suggestion</button>' : "<p>Check the source sentence or leave this word for later.</p>"}</section>`;
}
function reviewPage(job) {
  screenBox.innerHTML = `<div class="tools inboxFilters"><select id="decision" aria-label="Decision"><option value="pending">Proposed</option><option value="known">Already know</option><option value="filtered">Filtered out</option><option value="recheck">Reconsider rejected</option><option value="rejected">Rejected</option><option value="duplicate">Skipped duplicates</option><option value="accepted">Accepted</option></select>
 <select id="from" aria-label="Source"><option value="">Current sources</option><option>Words</option><option>Sentences</option><option>Unstructured</option><option value="earlier">Earlier imports</option></select>
 <select id="qualityFilter" aria-label="Translation review"><option value="">All reviews</option><option value="spelling">Suggested spellings</option><option value="uncertain">Review context</option><option value="suggestion">Suggested changes</option><option value="unchecked">Unchecked</option></select>
 <input type="search" id="query" placeholder="Find a word or sentence" aria-label="Search proposals"><button id="reload">Refresh</button></div>
 <p id="count" role="status"></p><div id="proposed"></div><button hidden id="more">Show more</button>`;
  if (job) {
    screenBox.insertAdjacentHTML(
      "afterbegin",
      `<p><button id="toQueue">← Queue</button> ${esc(job.label)} <button id="allTasks">All sources</button></p>`,
    );
    $("#toQueue").onclick = () => nav[5].click();
    $("#allTasks").onclick = () => nav[4].click();
  }
  const list = $("#proposed"),
    filter = $("#decision"),
    from = $("#from"),
    qualityFilter = $("#qualityFilter"),
    query = $("#query"),
    count = $("#count"),
    more = $("#more");
  let known = new Map();
  let rows = [],
    limit = 30,
    version = 0;
  function updateCounts() {
    for (const option of qualityFilter.options) {
      option.dataset.label ??= option.textContent;
      option.textContent =
        option.dataset.label +
        " · " +
        rows.filter(
          (c) =>
            !option.value ||
            (option.value === "spelling" && correction(c)) ||
            (c.quality?.verdict || "unchecked") === option.value,
        ).length;
    }
  }
  let loaded = [];
  function draw() {
    rows = loaded.filter((c) => {
      const source = c.source === "Reverso" ? "Unstructured" : c.source;
      const current = ["Words", "Unstructured", "Sentences"].includes(source);
      if (
        !from.value &&
        ["recheck", "duplicate", "rejected"].includes(filter.value)
      )
        return true;
      if (from.value === "earlier") return !current;
      return current && (!from.value || from.value === source);
    });
    const matches = rows.filter(
      (c) =>
        (!qualityFilter.value ||
          (qualityFilter.value === "spelling" && correction(c)) ||
          (c.quality?.verdict || "unchecked") === qualityFilter.value) &&
        wordKey(
          [
            c.word,
            c.meaning,
            c.example,
            c.origin,
            c.quality?.word,
            c.quality?.reason,
            c.quality?.meaning,
          ].join(" "),
        ).includes(wordKey(query.value)),
    );
    updateCounts();
    count.textContent =
      matches.length +
      " words · " +
      (filter.value === "pending"
        ? "New words. Exact matches are skipped automatically."
        : filter.options[filter.selectedIndex].text);
    more.hidden = matches.length <= limit;
    list.innerHTML =
      matches
        .slice(0, limit)
        .map((c, i) => {
          const edit = filter.value === "pending";
          const link =
            c.source === "Transcript" && Number.isInteger(c.seconds)
              ? `<small> · ${Math.floor(c.seconds / 60)}:${String(c.seconds % 60).padStart(2, "0")}</small>`
              : /^youtube:[\w-]{11}$/.test(c.source)
                ? `<a target="_blank" rel="noreferrer" href="https://youtu.be/${c.source.slice(8)}?t=${c.seconds || 0}">Watch context ↗</a>`
                : "";
          return `<article class="panel intake" data-i="${i}"><small>${esc(c.origin || c.source)}${c.rank ? " · Frequency #" + esc(String(c.rank)) : ""}${c.generated ? " · Generated example" : ""}</small> ${link}
 ${edit ? `<div class="pair"><input aria-label="Word" value="${esc(c.word)}"><input aria-label="English meaning" placeholder="English meaning" value="${esc(c.meaning)}"></div><textarea rows="2" aria-label="Sentence">${esc(c.example)}</textarea>${judgmentPanel(c)}<button data-choice="accept" class="primary">Add to practice</button> <button data-choice="know">Already know</button> <button data-choice="reject">Reject</button>` : `<h2>${esc(c.word)} · ${esc(c.meaning)}</h2><p>${esc(c.example)}</p>${filter.value === "duplicate" ? `<p>Already in practice · ${esc(c.duplicateOf || c.word)}</p>` : ""}${c.recheck && ["rejected", "recheck"].includes(filter.value) ? `<section class="quality"><b>Worth another look</b><p>${esc(c.recheck)}</p>${c.quality?.example ? `<p lang="${deck.language}">${esc(c.quality.example)}</p>` : ""}</section>` : ""}${filter.value === "accepted" ? (c.archived ? '<button data-choice="unarchive">Restore to practice</button>' : '<button data-choice="archive">Archive from practice</button>') : ""}${filter.value === "filtered" ? '<button data-choice="unfilter">Restore to inbox</button>' : filter.value === "known" ? '<button data-choice="unlearn">Restore to inbox</button>' : ["rejected", "recheck"].includes(filter.value) ? '<button data-choice="restore">Restore to inbox</button>' : ""}`}${filter.value === "recheck" ? '<button data-choice="dismiss">Keep rejected</button>' : ""}<output role="status"></output></article>`;
        })
        .join("") || "<p>No matching words in this view.</p>";
    list.onclick = async (e) => {
      const action = e.target.dataset.choice;
      if (!action) return;
      const box = e.target.closest("article"),
        c = matches[box.dataset.i],
        buttons = box.querySelectorAll("button");
      const headword = box.querySelector("input");
      if (action === "use") {
        const meaning = box.querySelector(
            'input[aria-label="English meaning"]',
          ),
          example = box.querySelector("textarea");
        const undo = e.target.dataset.undo === "1";
        if (!undo) {
          headword.dataset.original = headword.value;
          meaning.dataset.original = meaning.value;
          example.dataset.original = example.value;
        }
        if (c.quality.word) {
          headword.value = undo ? headword.dataset.original : c.quality.word;
        }
        if (c.quality.meaning)
          meaning.value = undo ? meaning.dataset.original : c.quality.meaning;
        if (c.quality.example)
          example.value = undo ? example.dataset.original : c.quality.example;
        e.target.dataset.undo = undo ? "0" : "1";
        e.target.textContent = undo ? "Use suggestion" : "Undo suggestion";
        return;
      }
      buttons.forEach((b) => (b.disabled = true));
      try {
        const [word, meaning, example] = [
          ...box.querySelectorAll("input,textarea"),
        ].map((x) => x.value.trim());
        if (action === "accept" && (!word || !meaning))
          throw Error("Enter a word and meaning.");
        if (action === "accept" && known.has(markedSentences.key(word)))
          throw Error("Already in practice. No card added.");
        await requestInbox(action, { term: c.term, word, meaning, example });
        if (action === "accept")
          for (const k of markedSentences.keys(word))
            known.set(k, { word, meaning });
        if (action === "archive" || action === "unarchive") {
          window.syncNow?.();
          c.archived = action === "archive";
          e.target.dataset.choice = c.archived ? "unarchive" : "archive";
          e.target.textContent = c.archived
            ? "Restore to practice"
            : "Archive from practice";
          box.querySelector("output").textContent = c.archived
            ? "Archived · progress saved"
            : "Restored";
          e.target.disabled = false;
          return;
        }
        if (action === "accept") window.syncNow?.();
        loaded = loaded.filter((x) => x !== c);
        rows = rows.filter((x) => x !== c);
        box.remove();
        updateCounts();
        if (!list.children.length) {
          if (rows.length) draw();
          else
            list.innerHTML =
              filter.value === "recheck"
                ? '<p>Review complete. <button id="backProposed">Open proposed words</button></p>'
                : "<p>No more words in this view.</p>";
          if ($("#backProposed"))
            $("#backProposed").onclick = () => {
              filter.value = "pending";
              filter.onchange();
            };
        }
        count.textContent =
          (action === "accept"
            ? "Added to practice"
            : action === "know"
              ? "Already known"
              : action === "reject" || action === "dismiss"
                ? "Rejected"
                : "Restored to inbox") +
          " · " +
          (action === "accept" ? word : c.word);
      } catch (err) {
        box.querySelector("output").textContent = err.message;
        buttons.forEach((b) => (b.disabled = false));
      }
    };
  }
  async function load() {
    const n = ++version;
    list.replaceChildren();
    count.textContent = "Loading…";
    loaded = [];
    rows = [];
    more.hidden = true;
    try {
      const status = filter.value === "recheck" ? "rejected" : filter.value;
      from.options[0].textContent = ["rejected", "duplicate"].includes(status)
        ? "All sources"
        : "Current sources";
      const data = await requestInbox("list", { status });
      if (n === version) {
        known = new Map();
        for (const x of [
          ...deck.cards,
          ...(data.library ?? []),
          ...state.added,
        ]) {
          for (const k of markedSentences.keys(x.word))
            known.set(k, { ...x, where: "In practice" });
        }
        loaded = data.items.filter(
          (c) =>
            (!job || job.id === c.job) &&
            (filter.value !== "recheck" || c.recheck),
        );
        if (status === "pending") {
          const proposed = new Map();
          loaded = loaded.filter((c) => {
            const key = markedSentences.key(c.word);
            if (known.has(key) || proposed.has(key)) return false;
            proposed.set(key, c);
            return true;
          });
          for (const c of loaded) {
            if (!correction(c)) continue;
            const key = markedSentences.key(c.quality.word);
            c.exact = known.get(key) || proposed.get(key);
          }
        }
        limit = 30;
        draw();
      }
    } catch (e) {
      count.textContent = e.message;
    }
  }
  if (!job && new URLSearchParams(location.search).get("view") === "spelling") {
    filter.value = "pending";
    qualityFilter.value = "spelling";
  }
  if (!job && new URLSearchParams(location.search).get("view") === "recheck")
    filter.value = "recheck";
  if (!job && new URLSearchParams(location.search).get("view") === "judgment") {
    qualityFilter.value = "uncertain";
    from.value = "Unstructured";
  }
  filter.onchange = () => {
    if (!job && location.search.includes("view="))
      history.replaceState(null, "", location.pathname);
    query.value = "";
    from.value = "";
    qualityFilter.value = "";
    load();
  };
  $("#reload").onclick = load;
  qualityFilter.onchange = from.onchange = query.oninput = draw;
  more.onclick = () => {
    limit += 30;
    draw();
  };
  load();
}
let queueTimer;
function queuePage() {
  screenBox.innerHTML = `<section class="queueView">
  <div class="row"><b id="totals" role="status">Checking tasks…</b><button id="refreshQueue">Refresh</button></div>
  <p>${processingHint()} This page updates every 15 seconds.</p>
  <div id="queueError" role="alert"></div><div id="tasks"></div>
  <a href="?view=spelling">Review suggested spellings</a> <button id="newTask">Add another source</button></section>`;
  const tasks = $("#tasks"),
    totals = $("#totals"),
    error = $("#queueError"),
    refresh = $("#refreshQueue");
  const labels = {
    queued: "Queued",
    running: "Running",
    ready: "Completed",
    failed: "Failed",
  };
  const sources = {
    words: "Words",
    sentences: "Sentences",
    unstructured: "Unstructured",
    reverso: "Unstructured · Reverso",
  };
  let loading = false,
    previous = "";
  async function load() {
    if (!tasks.isConnected || loading) return;
    loading = true;
    refresh.disabled = true;
    try {
      const { jobs } = await requestInbox("jobs");
      if (!tasks.isConnected) return;
      error.textContent = "";
      const snapshot = JSON.stringify(jobs);
      if (previous === snapshot) return;
      if (
        jobs.some(
          (j) => ["words", "sentences"].includes(j.kind) && j.practicing,
        )
      )
        window.syncNow?.();
      previous = snapshot;
      const count = (s) => jobs.filter((j) => j.status === s).length;
      totals.textContent =
        count("queued") +
        " queued · " +
        count("running") +
        " running · " +
        count("failed") +
        " failed";
      tasks.innerHTML =
        jobs
          .map(
            (j, i) => `<article class="panel task">
      <div class="row"><small>${sources[j.kind]}</small><b class="taskState ${esc(j.status)}">${labels[j.status]}</b></div>
      <h2>${esc(j.label)}</h2>
      <p>Updated ${esc(new Date(j.updated * 1000).toLocaleString())}</p>
      ${["words", "sentences"].includes(j.kind) ? `<p><b>${j.practicing || 0} in practice</b> · Translated words are added automatically.</p>` : ""}
      ${j.note ? `<p>${esc(j.note)}</p>` : ""}
      ${j.translations || j.examples ? `<p>Missing in pending words · Translations: ${j.translations} · Examples: ${j.examples}</p>` : ""}
      ${j.reviewed ? `<p>Translations and examples checked · ${j.reviewed} of ${j.pending} pending words</p>` : ""}
      ${j.pending ? `<button class="primary" data-review="${i}">${["words", "sentences"].includes(j.kind) ? "Check" : "Review"} ${j.pending} ${j.pending === 1 ? "word" : "words"}</button>` : ""}
      ${j.uncertain && ["ready", "failed"].includes(j.status) ? `<button data-explain="${i}">Explain ${j.uncertain} uncertain entries</button>` : ""}
      ${j.pending && ["ready", "failed"].includes(j.status) ? `<button data-quality="${i}">Review translations and examples</button>` : ""}
      ${(j.translations || j.examples) && ["ready", "failed"].includes(j.status) ? `<button data-fill="${i}">Retry missing translations &amp; examples</button>` : ""}
      ${["ready", "failed"].includes(j.status) ? `<button data-retry="${i}">${j.status === "failed" ? "Retry" : "Process again"}</button>` : ""}</article>`,
          )
          .join("") || "<p>No tasks yet. Add a source to get started.</p>";
      tasks.onclick = async (e) => {
        const job = jobs[e.target.dataset.review];
        if (job) {
          page = 4;
          render(job);
          window.scrollTo(0, 0);
          return;
        }
        const fill = e.target.dataset.fill;
        const quality = e.target.dataset.quality;
        const explain = e.target.dataset.explain;
        const retry =
          jobs[explain ?? quality ?? fill ?? e.target.dataset.retry];
        if (!retry) return;
        e.target.disabled = true;
        try {
          await requestInbox(
            explain !== undefined
              ? "explain"
              : quality !== undefined
                ? "quality"
                : fill === undefined
                  ? "refresh"
                  : "repair",
            {
              id: retry.id,
            },
          );
          await load();
        } catch (err) {
          error.textContent = err.message;
        } finally {
          e.target.disabled = false;
        }
      };
    } catch (err) {
      error.textContent = err.message;
      if (!previous) totals.textContent = "Queue unavailable";
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }
  refresh.onclick = load;
  $("#newTask").onclick = () => nav[3].click();
  queueTimer = setInterval(() => {
    if (!document.hidden) load();
  }, 15000);
  load();
}
