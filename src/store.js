import fs from "node:fs";
import path from "node:path";
import {
  BRIEFINGS_DIR,
  FEEDBACK_PATH,
  RUNS_PATH,
  monthKey,
  readJSON,
  readJSONL,
  truncate,
  writeJSON,
} from "./util.js";

export function briefingBaseName(date, cadence) {
  return `${date}.${cadence}`;
}

export function saveBriefing(date, cadence, briefing, markdown) {
  const base = briefingBaseName(date, cadence);
  writeJSON(path.join(BRIEFINGS_DIR, `${base}.json`), briefing);
  fs.writeFileSync(path.join(BRIEFINGS_DIR, `${base}.md`), markdown, "utf8");
  return { json: `${base}.json`, md: `${base}.md` };
}

// Index of stored briefings, newest first. [{file, date, cadence}]
export function listBriefings() {
  let files = [];
  try {
    files = fs.readdirSync(BRIEFINGS_DIR).filter((f) => f.endsWith(".json"));
  } catch {
    return [];
  }
  return files
    .map((file) => {
      const m = file.match(/^(\d{4}-\d{2}-\d{2})\.(daily|weekly|monthly)\.json$/);
      return m ? { file, date: m[1], cadence: m[2] } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date) || a.cadence.localeCompare(b.cadence));
}

export function loadBriefing(file) {
  return readJSON(path.join(BRIEFINGS_DIR, file));
}

// One-line-per-item digest of a briefing, for continuity prompts.
export function digestBriefing(entry, briefing, { full = false } = {}) {
  const lines = [`${entry.date} ${entry.cadence.toUpperCase()}: ${truncate(briefing.headline_assessment, 300)}`];
  for (const item of briefing.items || []) {
    lines.push(
      `  - [${item.importance}] ${item.headline} (themes: ${(item.themes || []).join(", ") || "none"}; thread: ${item.thread?.slug || "none"})`
    );
    if (full) {
      lines.push(`    Assessment: ${truncate(item.assessment?.judgment || "", 240)} [${item.assessment?.probability}, ${item.assessment?.confidence} confidence]`);
    }
  }
  return lines.join("\n");
}

// Recent coverage digest for the daily prompt: the last N briefings, compact.
export function buildCoverageDigest({ max = 8 } = {}) {
  const entries = listBriefings();
  const out = [];
  for (const entry of entries) {
    if (out.length >= max) break;
    const b = loadBriefing(entry.file);
    if (!b) continue;
    out.push(digestBriefing(entry, b));
  }
  return out.length ? out.join("\n") : null;
}

// Period digest for weekly/monthly synthesis: fuller item detail.
export function buildPeriodDigest({ sinceDate, cadences }) {
  const entries = listBriefings()
    .filter((e) => e.date >= sinceDate && cadences.includes(e.cadence))
    .sort((a, b) => a.date.localeCompare(b.date));
  const out = [];
  for (const entry of entries) {
    const b = loadBriefing(entry.file);
    if (!b) continue;
    out.push(digestBriefing(entry, b, { full: true }));
  }
  return out.length ? out.join("\n\n") : null;
}

// ---- Feedback ----

export function loadFeedback() {
  return readJSON(FEEDBACK_PATH, []);
}

export function addFeedback(entry) {
  const all = loadFeedback();
  all.push(entry);
  writeJSON(FEEDBACK_PATH, all);
  return all.length;
}

export function buildFeedbackDigest({ decayDays = 60, today }) {
  const cutoff = new Date(Date.parse(today) - decayDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const recent = loadFeedback().filter((f) => f.date >= cutoff);
  if (!recent.length) return null;
  return recent
    .slice(-40)
    .map((f) => `- [${f.verdict}] ${truncate(f.headline || f.item_id, 120)}${f.note ? ` (note: ${truncate(f.note, 120)})` : ""}`)
    .join("\n");
}

// ---- Run log and spend ----

export function recordRun(entry) {
  appendRun(entry);
}

function appendRun(entry) {
  const record = { ts: new Date().toISOString(), ...entry };
  // Kept as JSONL so a crashed run can never corrupt prior records.
  fsAppend(RUNS_PATH, JSON.stringify(record) + "\n");
}

function fsAppend(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, text, "utf8");
}

export function loadRuns() {
  return readJSONL(RUNS_PATH);
}

export function monthSpendUSD(isoDate) {
  const mk = monthKey(isoDate);
  return loadRuns()
    .filter((r) => (r.date || r.ts || "").slice(0, 7) === mk && !r.dry_run)
    .reduce((sum, r) => sum + (r.costUSD || 0), 0);
}
