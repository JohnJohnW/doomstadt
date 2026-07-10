/* Doomstadt dashboard. Vanilla, no dependencies. Everything rendered here is
   escaped; the record is trusted but the habit is not negotiable. */

const main = document.getElementById("main");

function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function api(path) {
  const res = await fetch(path);
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      detail = (await res.json()).error || detail;
    } catch { /* body was not JSON; the status stands */ }
    throw new Error(detail);
  }
  return res.json();
}

function loading() {
  main.innerHTML = '<p class="loading">Confirming sources.</p>';
}

function failState(err) {
  main.innerHTML = `<div class="error-state">The record could not be retrieved. ${esc(err.message)}</div>`;
}

function setActiveNav(view) {
  document.querySelectorAll("#nav a[data-view]").forEach((a) => {
    a.classList.toggle("active", a.dataset.view === view);
  });
}

/* ---- Briefing view ---- */

function verdictButtons(briefingFile, item) {
  return `<div class="verdicts" data-file="${esc(briefingFile)}" data-item="${esc(item.id)}" data-headline="${esc(item.headline)}">
    <button data-verdict="important" title="Genuinely important. Raises emphasis on this ground for the next 60 days.">Important</button>
    <button data-verdict="signal" title="Worth having. Keeps selection as it is.">Signal</button>
    <button data-verdict="noise" title="Down-weights items like this for 60 days. Genuinely new developments are never suppressed.">Noise</button>
    <span class="ack"></span>
  </div>`;
}

function renderItem(briefingFile, item, index) {
  let para = 0;
  const body = (item.body || [])
    .map((p) => {
      para += 1;
      return `<p class="numbered"><span class="paranum">${index + 1}.${para}</span>${esc(p)}</p>`;
    })
    .join("");

  const facts = (item.facts || [])
    .map((f) => {
      const src = f.source_url
        ? `<a href="${esc(f.source_url)}" target="_blank" rel="noopener">${esc(f.source_name)}</a>`
        : esc(f.source_name);
      return `<li>${esc(f.claim)} <span class="stance">${src} [${esc(f.stance)}]</span><span class="grade" title="Admiralty grade. Source reliability A to F, information credibility 1 to 6.">${esc(f.grade)}</span> <span class="checked">${esc(f.checked)}</span></li>`;
    })
    .join("");

  const a = item.assessment || {};
  const band = a.probability && a.probability !== "not applicable" ? `${esc(a.probability)} / ` : "";
  const assessment = `<div class="assessment">
    <div class="bands">Assessment: ${band}${esc(a.confidence || "")} confidence</div>
    <div>${esc(a.judgment || "")}</div>
    ${a.basis ? `<div class="basis">Basis: ${esc(a.basis)}</div>` : ""}
    ${a.assumptions?.length ? `<ul>${a.assumptions.map((x) => `<li>Assumption: ${esc(x)}</li>`).join("")}</ul>` : ""}
    ${a.indicators?.length ? `<ul>${a.indicators.map((x) => `<li>Watch: ${esc(x)}</li>`).join("")}</ul>` : ""}
  </div>`;

  const unknowns = item.unknowns?.length
    ? `<ul class="unknowns">${item.unknowns.map((u) => `<li>Not known: ${esc(u)}</li>`).join("")}</ul>`
    : "";

  const chips = [
    `<span class="chip imp-${item.importance}">importance ${item.importance}/5</span>`,
    `<span class="chip">${esc(item.region)}</span>`,
    ...(item.themes || []).map((t) => `<span class="chip">${esc(t)}</span>`),
  ].join("");

  return `<article class="item">
    <h2>${index + 1}. ${esc(item.headline)}</h2>
    <div class="item-tags">${chips}</div>
    ${body}
    ${facts ? `<div class="facts"><span class="section-label">Facts and sourcing</span><ul>${facts}</ul></div>` : ""}
    ${assessment}
    ${unknowns}
    ${item.thread ? `<p class="thread-note">thread ${esc(item.thread.slug)} [${esc(item.thread.status)}]: ${esc(item.thread.update)}</p>` : ""}
    ${item.prior_coverage ? `<p class="prior-note">prior coverage: ${esc(item.prior_coverage)}</p>` : ""}
    ${verdictButtons(briefingFile, item)}
  </article>`;
}

function switcher(index, entry) {
  const idx = index.findIndex((e) => e.file === entry.file);
  const newer = index[idx - 1];
  const older = index[idx + 1];
  const link = (target, label) =>
    target
      ? `<a href="#/briefing/${encodeURIComponent(target.file)}">${label}</a>`
      : `<a class="disabled">${label}</a>`;
  const options = index
    .map(
      (e) =>
        `<option value="${esc(e.file)}"${e.file === entry.file ? " selected" : ""}>${esc(e.date)} ${esc(e.cadence)}</option>`
    )
    .join("");
  return `<div class="switcher">
    ${link(older, "Older")}
    <select id="brief-select" aria-label="Choose a briefing">${options}</select>
    ${link(newer, "Newer")}
  </div>`;
}

function renderBriefing(index, entry, b) {
  const meta = b.meta || {};
  const parts = [];
  parts.push(switcher(index, entry));
  if (meta.demo) {
    parts.push(`<div class="demo-banner">SPECIMEN BRIEFING. Produced to demonstrate the format, not to inform. A live run replaces it.</div>`);
  }
  parts.push(`<div class="brief-meta"><span>${esc(entry.cadence)} brief</span><span>${esc(entry.date)}</span></div>`);
  parts.push(`<div class="bluf"><span class="label">Bottom line</span>${esc(b.headline_assessment)}</div>`);

  (b.items || []).forEach((item, i) => parts.push(renderItem(entry.file, item, i)));
  if (!b.items?.length) {
    parts.push('<p class="empty">Nothing met the standard this period. Silence after checking is a finding.</p>');
  }

  if (b.watchlist?.length) {
    parts.push(`<div class="aux-section"><span class="section-label">Watchlist</span><ul>${b.watchlist
      .map((w) => `<li><strong>${esc(w.thread)}</strong>: ${esc(w.note)}${w.expected_next ? ` Next expected: ${esc(w.expected_next)}` : ""}</li>`)
      .join("")}</ul></div>`);
  }
  if (b.hindsight?.length) {
    parts.push(`<div class="aux-section"><span class="section-label">Hindsight</span><ul>${b.hindsight.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>`);
  }
  if (b.silence_note) {
    parts.push(`<div class="aux-section"><span class="section-label">Checked, nothing to report</span><p>${esc(b.silence_note)}</p></div>`);
  }
  if (b.preference_note) {
    parts.push(`<div class="aux-section"><span class="section-label">Reader preference adjustments</span><p>${esc(b.preference_note)}</p></div>`);
  }

  if (meta.usage) {
    const inputTotal = (meta.usage.input_tokens || 0) + (meta.usage.cache_read_input_tokens || 0) + (meta.usage.cache_creation_input_tokens || 0);
    parts.push(`<div class="run-footer">model ${esc(meta.model)} | ${meta.usage.searches ?? 0} searches | ${inputTotal} in / ${meta.usage.output_tokens ?? 0} out | est. $${Number(meta.costUSD || 0).toFixed(3)}</div>`);
  }

  main.innerHTML = parts.join("\n");

  const select = document.getElementById("brief-select");
  if (select) {
    select.addEventListener("change", () => {
      location.hash = `#/briefing/${encodeURIComponent(select.value)}`;
    });
  }

  main.querySelectorAll(".verdicts button").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const wrap = btn.closest(".verdicts");
      const ack = wrap.querySelector(".ack");
      try {
        const res = await fetch("/api/feedback", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            briefing: wrap.dataset.file,
            item_id: wrap.dataset.item,
            headline: wrap.dataset.headline,
            verdict: btn.dataset.verdict,
          }),
        });
        const body = await res.json();
        ack.textContent = res.ok ? body.message : `Not recorded: ${body.error}`;
        if (res.ok) {
          wrap.querySelectorAll("button").forEach((b) => b.classList.remove("chosen"));
          btn.classList.add("chosen");
        }
      } catch {
        ack.textContent = "Not recorded: the server did not answer.";
      }
    });
  });
}

async function viewBriefing(file) {
  loading();
  const index = await api("/api/briefings");
  if (!index.length) {
    main.innerHTML = `<p class="empty">No briefings on record. Run one: <code>doomstadt daily</code>, or seed specimens with <code>doomstadt demo</code>.</p>`;
    return;
  }
  const entry = (file && index.find((e) => e.file === file)) || index[0];
  const b = await api(`/api/briefings/${encodeURIComponent(entry.file)}`);
  renderBriefing(index, entry, b);
}

/* ---- Archive ---- */

async function viewArchive() {
  loading();
  const index = await api("/api/briefings");
  if (!index.length) {
    main.innerHTML = `<p class="empty">The archive is empty. It will not remain so. Run <code>doomstadt daily</code>.</p>`;
    return;
  }
  main.innerHTML = `<ul class="archive-list">${index
    .map(
      (e) =>
        `<li><a class="archive-row" href="#/briefing/${encodeURIComponent(e.file)}">
          <span class="date">${esc(e.date)}</span>
          <span class="cadence">${esc(e.cadence)}</span>
          <span class="count">${e.items} item${e.items === 1 ? "" : "s"}${e.demo ? ", specimen" : ""}</span>
          <span class="snippet">${esc(e.headline)}</span>
        </a></li>`
    )
    .join("")}</ul>`;
}

/* ---- Ledger ---- */

async function viewLedger() {
  loading();
  const ledger = await api("/api/ledger");
  const threads = Object.values(ledger.threads || {}).sort((a, b) =>
    (b.last_seen || "").localeCompare(a.last_seen || "")
  );
  const entities = Object.values(ledger.entities || {}).sort((a, b) => (b.appearances || 0) - (a.appearances || 0));

  if (!threads.length && !entities.length) {
    main.innerHTML = '<p class="empty">The ledger is empty. It will not remain so.</p>';
    return;
  }

  const threadRows = threads
    .map((t) => {
      const last = t.history?.[t.history.length - 1];
      return `<tr>
        <td class="mono">${esc(t.slug)}</td>
        <td>${esc(t.title)}<br><small>${esc(last?.note || "")}</small>${t.expected_next ? `<br><small>Next expected: ${esc(t.expected_next)}</small>` : ""}</td>
        <td><span class="status-pill ${esc(t.status)}">${esc(t.status)}</span></td>
        <td class="mono">${esc(t.first_seen || "")} to ${esc(t.last_seen || "")}</td>
      </tr>`;
    })
    .join("");

  const entityRows = entities
    .map(
      (e) => `<tr>
        <td class="mono">${esc(e.slug)}</td>
        <td>${esc(e.name)} <small>(${esc(e.type)})</small>${e.assessment ? `<br><small>${esc(e.assessment)}</small>` : ""}</td>
        <td class="mono">${e.appearances}x</td>
        <td class="mono">${esc(e.last_seen || "")}</td>
      </tr>`
    )
    .join("");

  main.innerHTML = `
    <span class="section-label">Threads</span>
    <table class="ledger-table"><thead><tr><th>Slug</th><th>Thread</th><th>Status</th><th>Span</th></tr></thead><tbody>${threadRows}</tbody></table>
    <span class="section-label">Entities</span>
    <table class="ledger-table"><thead><tr><th>Slug</th><th>Entity</th><th>Seen</th><th>Last</th></tr></thead><tbody>${entityRows}</tbody></table>`;
}

/* ---- Attention ---- */

function isoWeekLabel(dateStr) {
  const d = new Date(dateStr + "T00:00:00Z");
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const ftDay = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ftDay + 3);
  const week = 1 + Math.round((d - firstThursday) / (7 * 24 * 3600 * 1000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function heatTable(rows, keyFn, title, weeks) {
  const counts = new Map();
  for (const r of rows) {
    for (const key of keyFn(r)) {
      if (!counts.has(key)) counts.set(key, new Map());
      const w = isoWeekLabel(r.date);
      counts.get(key).set(w, (counts.get(key).get(w) || 0) + 1);
    }
  }
  const keys = [...counts.entries()]
    .map(([k, m]) => [k, [...m.values()].reduce((a, b) => a + b, 0)])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 14)
    .map(([k]) => k);
  if (!keys.length) return "";

  const head = weeks.map((w) => `<th>${esc(w.slice(5))}</th>`).join("");
  const body = keys
    .map((k) => {
      const cells = weeks
        .map((w) => {
          const c = counts.get(k).get(w) || 0;
          const level = c === 0 ? 0 : Math.min(4, c);
          return `<td class="h${level}">${c || ""}</td>`;
        })
        .join("");
      return `<tr><th>${esc(k)}</th>${cells}</tr>`;
    })
    .join("");
  return `<span class="section-label">${esc(title)}</span>
    <div class="heat-wrap"><table class="heat"><thead><tr><th></th>${head}</tr></thead><tbody>${body}</tbody></table></div><br>`;
}

async function viewAttention() {
  loading();
  const rows = await api("/api/attention");
  if (!rows.length) {
    main.innerHTML = '<p class="empty">No items on record yet, so attention has nothing to cluster.</p>';
    return;
  }
  const weekSet = [...new Set(rows.map((r) => isoWeekLabel(r.date)))].sort();
  const weeks = weekSet.slice(-10);
  main.innerHTML =
    '<p class="attention-note">Where coverage has clustered over the last twelve months of record, by ISO week. Counts are items, shaded by volume. A hot row is a question: is the world moving there, or is the collection?</p><br>' +
    heatTable(rows, (r) => r.themes, "By theme", weeks) +
    heatTable(rows, (r) => [r.region], "By region", weeks) +
    heatTable(rows, (r) => r.entities, "By entity", weeks);
}

/* ---- Status ---- */

async function viewStatus() {
  loading();
  const s = await api("/api/status");
  const pct = Math.min(100, Math.round((s.spendMonthUSD / (s.budgetUSD || 1)) * 100));
  const runs = s.recentRuns
    .map((r) => {
      const label = r.ok ? (r.dry_run ? "specimen" : "ok") : "FAILED";
      const detail = r.ok ? `$${Number(r.costUSD).toFixed(3)}, ${r.searches} searches` : esc(r.error || "");
      return `<tr><td class="mono">${esc((r.ts || "").slice(0, 16).replace("T", " "))}</td><td class="mono">${esc(r.cadence || "")}</td><td class="mono">${label}</td><td>${detail}</td></tr>`;
    })
    .join("");

  main.innerHTML = `
    <span class="section-label">Treasury</span>
    <p class="mono-line">$${s.spendMonthUSD.toFixed(2)} of $${s.budgetUSD.toFixed(2)} spent this month (estimated). ${
      s.spendMonthUSD >= s.budgetUSD
        ? "The ceiling is reached; runs will be declined until it is raised."
        : "The treasury holds."
    }</p>
    <div class="spend-bar"><div class="fill ${pct > 80 ? "hot" : ""}" style="width:${pct}%"></div></div>
    <br>
    <span class="section-label">Standing orders</span>
    <p class="mono-line">daily ${esc(s.schedule?.daily)} on ${esc(s.models?.daily)} | weekly ${esc(s.schedule?.weeklyDay)} ${esc(s.schedule?.weekly)} on ${esc(s.models?.weekly)} | monthly day ${esc(String(s.schedule?.monthlyDay))} at ${esc(s.schedule?.monthly)} on ${esc(s.models?.monthly)}</p>
    <p class="mono-line">${s.briefingCount} briefings on record. The record lives in data/ on this machine and nowhere else.</p>
    <br>
    <span class="section-label">Recent runs</span>
    <table class="ledger-table"><thead><tr><th>When</th><th>Cadence</th><th>Result</th><th>Detail</th></tr></thead><tbody>${
      runs || '<tr><td colspan="4">No runs on record.</td></tr>'
    }</tbody></table>`;
}

/* ---- Router ---- */

async function route() {
  const hash = location.hash || "#/briefing";
  const [, view, arg] = hash.split("/");
  setActiveNav(view || "briefing");
  try {
    if (view === "archive") await viewArchive();
    else if (view === "ledger") await viewLedger();
    else if (view === "attention") await viewAttention();
    else if (view === "status") await viewStatus();
    else await viewBriefing(arg ? decodeURIComponent(arg) : null);
  } catch (err) {
    failState(err);
  }
}

async function boot() {
  try {
    const s = await api("/api/status");
    if (s.masthead?.title) document.getElementById("masthead-title").textContent = s.masthead.title;
    if (s.masthead?.tagline) document.getElementById("masthead-tagline").textContent = s.masthead.tagline;
    if (s.masthead?.caveat) document.getElementById("caveat").textContent = s.masthead.caveat;
  } catch {
    // The masthead defaults stand if status is unavailable.
  }
  window.addEventListener("hashchange", route);
  await route();
}

boot();
