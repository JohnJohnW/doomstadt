import { LEDGER_PATH, readJSON, writeJSON } from "./util.js";

const HISTORY_CAP = 60;

export function emptyLedger() {
  return { entities: {}, threads: {}, themes: {} };
}

export function loadLedger() {
  return readJSON(LEDGER_PATH, emptyLedger());
}

export function saveLedger(ledger) {
  writeJSON(LEDGER_PATH, ledger);
}

// Deterministic merge. The model proposes updates; the code owns the record.
export function applyLedgerUpdates(ledger, updates, date) {
  if (!updates) return ledger;

  for (const e of updates.entities || []) {
    if (!e?.slug) continue;
    const existing = ledger.entities[e.slug] || {
      slug: e.slug,
      name: e.name || e.slug,
      type: e.type || "other",
      first_seen: date,
      appearances: 0,
      assessment: null,
      history: [],
    };
    existing.name = e.name || existing.name;
    existing.type = e.type || existing.type;
    existing.last_seen = date;
    existing.appearances += 1;
    if (e.assessment) existing.assessment = e.assessment;
    existing.history.push({ date, note: e.note || "" });
    existing.history = existing.history.slice(-HISTORY_CAP);
    ledger.entities[e.slug] = existing;
  }

  for (const t of updates.threads || []) {
    if (!t?.slug) continue;
    const existing = ledger.threads[t.slug] || {
      slug: t.slug,
      title: t.title || t.slug,
      status: "new",
      first_seen: date,
      appearances: 0,
      expected_next: null,
      history: [],
    };
    existing.title = t.title || existing.title;
    existing.status = t.status || existing.status;
    existing.last_seen = date;
    existing.appearances += 1;
    existing.expected_next = t.expected_next ?? existing.expected_next;
    existing.history.push({ date, status: existing.status, note: t.note || "" });
    existing.history = existing.history.slice(-HISTORY_CAP);
    ledger.threads[t.slug] = existing;
  }

  for (const th of updates.themes || []) {
    if (!th?.slug) continue;
    const existing = ledger.themes[th.slug] || {
      slug: th.slug,
      name: th.name || th.slug,
      first_seen: date,
      appearances: 0,
    };
    existing.name = th.name || existing.name;
    existing.last_seen = date;
    existing.appearances += 1;
    ledger.themes[th.slug] = existing;
  }

  return ledger;
}

// Compact textual memory for the collection prompt. Open threads first, then
// recently active entities. Capped so the prompt stays lean.
export function digestLedger(ledger, { maxThreads = 20, maxEntities = 25 } = {}) {
  const threads = Object.values(ledger.threads || {})
    .filter((t) => t.status === "new" || t.status === "developing")
    .sort((a, b) => (b.last_seen || "").localeCompare(a.last_seen || ""))
    .slice(0, maxThreads);
  const dormant = Object.values(ledger.threads || {})
    .filter((t) => t.status === "dormant")
    .sort((a, b) => (b.last_seen || "").localeCompare(a.last_seen || ""))
    .slice(0, 8);
  const entities = Object.values(ledger.entities || {})
    .sort((a, b) => (b.last_seen || "").localeCompare(a.last_seen || ""))
    .slice(0, maxEntities);

  const lines = [];
  if (threads.length) {
    lines.push("OPEN THREADS:");
    for (const t of threads) {
      const last = t.history[t.history.length - 1];
      lines.push(
        `- ${t.slug} [${t.status}] ${t.title}. Last (${t.last_seen}): ${last?.note || "no note"}${t.expected_next ? ` Next expected: ${t.expected_next}` : ""}`
      );
    }
  }
  if (dormant.length) {
    lines.push("DORMANT THREADS (revive only on real movement):");
    for (const t of dormant) lines.push(`- ${t.slug}: ${t.title} (last ${t.last_seen})`);
  }
  if (entities.length) {
    lines.push("TRACKED ENTITIES:");
    for (const e of entities) {
      lines.push(
        `- ${e.slug} (${e.type}) ${e.name}, seen ${e.appearances}x, last ${e.last_seen}${e.assessment ? `. Assessment: ${e.assessment}` : ""}`
      );
    }
  }
  return lines.length ? lines.join("\n") : null;
}
