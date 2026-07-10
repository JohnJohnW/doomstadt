import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_DIR = path.join(ROOT, "data");
export const BRIEFINGS_DIR = path.join(DATA_DIR, "briefings");
export const CACHE_DIR = path.join(DATA_DIR, "cache");
export const LEDGER_PATH = path.join(DATA_DIR, "ledger.json");
export const FEEDBACK_PATH = path.join(DATA_DIR, "feedback.json");
export const RUNS_PATH = path.join(DATA_DIR, "runs.jsonl");

export function ensureDataDirs() {
  for (const dir of [DATA_DIR, BRIEFINGS_DIR, CACHE_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readJSON(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJSON(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", "utf8");
}

export function appendJSONL(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(value) + "\n", "utf8");
}

export function readJSONL(file) {
  try {
    return fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

// Local calendar date (YYYY-MM-DD) in the configured timezone.
export function localISODate(timezone, date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function monthKey(isoDate) {
  return isoDate.slice(0, 7);
}

export function daysAgoISO(timezone, days) {
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return localISODate(timezone, d);
}

export function slugify(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

// House style: no em dashes anywhere, in interface copy or generated text.
// The prompts forbid them; this is the enforcement layer for anything that
// slips through. En dashes are normalised too, since they read the same way.
const DASH_RE = /\s*[\u2014\u2013]\s*/g;

export function stripDashes(text) {
  return String(text).replace(DASH_RE, ", ");
}

export function sanitizeVoice(value, counter = { count: 0 }) {
  if (typeof value === "string") {
    const cleaned = stripDashes(value);
    if (cleaned !== value) counter.count += 1;
    return cleaned;
  }
  if (Array.isArray(value)) return value.map((v) => sanitizeVoice(v, counter));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = sanitizeVoice(v, counter);
    return out;
  }
  return value;
}

export function usd(n) {
  return `$${Number(n || 0).toFixed(2)}`;
}

export function truncate(text, max) {
  const s = String(text ?? "");
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
