import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { loadConfig } from "./config.js";
import { loadLedger } from "./ledger.js";
import {
  addFeedback,
  listBriefings,
  loadBriefing,
  loadRuns,
  monthSpendUSD,
} from "./store.js";
import { BRIEFINGS_DIR, ROOT, daysAgoISO, ensureDataDirs, localISODate } from "./util.js";

const WEB_DIR = path.join(ROOT, "web");
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function notFound(res, detail) {
  json(res, 404, { error: detail || "The record holds no such entry." });
}

function serveStatic(res, filePath) {
  // Resolve and confine to the web directory. Paths are untrusted input.
  const resolved = path.resolve(WEB_DIR, "." + filePath);
  if (!resolved.startsWith(WEB_DIR + path.sep) && resolved !== path.join(WEB_DIR, "index.html")) {
    return notFound(res);
  }
  fs.readFile(resolved, (err, data) => {
    if (err) return notFound(res);
    res.writeHead(200, { "content-type": MIME[path.extname(resolved)] || "application/octet-stream" });
    res.end(data);
  });
}

function safeBriefingFile(name) {
  return /^\d{4}-\d{2}-\d{2}\.(daily|weekly|monthly)\.json$/.test(name) ? name : null;
}

// Briefing index enriched for the archive: headline, item count, demo flag.
function briefingIndex() {
  return listBriefings().map((e) => {
    const b = loadBriefing(e.file);
    return {
      ...e,
      headline: b ? String(b.headline_assessment || "").slice(0, 180) : "",
      items: b?.items?.length ?? 0,
      demo: !!b?.meta?.demo,
    };
  });
}

// Attention index: one row per item, windowed to the last 12 months so the
// payload and the parse stay bounded as the record grows over years.
function attentionIndex(cfg) {
  const cutoff = daysAgoISO(cfg.timezone, 366);
  const rows = [];
  for (const entry of listBriefings()) {
    if (entry.date < cutoff) continue;
    const b = loadBriefing(entry.file);
    if (!b) continue;
    for (const item of b.items || []) {
      rows.push({
        date: entry.date,
        cadence: entry.cadence,
        file: entry.file,
        id: item.id,
        headline: item.headline,
        region: item.region,
        themes: item.themes || [],
        entities: item.entities || [],
        importance: item.importance,
        thread: item.thread?.slug || null,
      });
    }
  }
  return rows;
}

function statusPayload(cfg) {
  const today = localISODate(cfg.timezone);
  const runs = loadRuns();
  return {
    today,
    masthead: cfg.masthead,
    spendMonthUSD: Number(monthSpendUSD(today).toFixed(3)),
    budgetUSD: cfg.budget?.monthlyUSD ?? 15,
    models: cfg.models,
    schedule: cfg.schedule,
    briefingCount: listBriefings().length,
    recentRuns: runs.slice(-10).reverse().map((r) => ({
      ts: r.ts,
      date: r.date,
      cadence: r.cadence,
      ok: r.ok,
      dry_run: !!r.dry_run,
      costUSD: r.costUSD ?? 0,
      searches: r.usage?.searches ?? 0,
      error: r.error || null,
    })),
  };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 64 * 1024) reject(new Error("body too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

// Markdown-lite renderer for the study view: headings, bold, lists, links.
// The source is our own generated markdown, not arbitrary input, but every
// interpolated string is still escaped.
function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(s) {
  let out = esc(s);
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

function mdToHtml(md) {
  const lines = md.split("\n");
  const out = [];
  let inList = false;
  for (const line of lines) {
    if (/^\s*[-*]\s+/.test(line)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^\s*[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
    if (/^#\s+/.test(line)) out.push(`<h1>${inline(line.slice(2))}</h1>`);
    else if (/^##\s+/.test(line)) out.push(`<h2>${inline(line.slice(3))}</h2>`);
    else if (/^###\s+/.test(line)) out.push(`<h3>${inline(line.slice(4))}</h3>`);
    else if (/^---+$/.test(line.trim())) out.push("<hr>");
    else if (/^\d+\.\s+/.test(line)) out.push(`<p class="numbered">${inline(line)}</p>`);
    else if (line.trim() === "" || line.trim() === "\\newpage") out.push("");
    else out.push(`<p>${inline(line)}</p>`);
  }
  if (inList) out.push("</ul>");
  return out.join("\n");
}

function studyPage(cfg, from, to) {
  const entries = listBriefings()
    .filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
    .sort((a, b) => a.date.localeCompare(b.date));
  const sections = [];
  for (const e of entries) {
    try {
      const md = fs.readFileSync(path.join(BRIEFINGS_DIR, e.file.replace(/\.json$/, ".md")), "utf8");
      sections.push(`<section class="brief">${mdToHtml(md)}</section>`);
    } catch {
      // A briefing without its markdown twin is skipped, not fatal.
    }
  }
  const m = cfg.masthead || {};
  const range = from || to ? ` ${esc(from || "start")} to ${esc(to || "present")}` : "";
  const body = sections.length
    ? sections.join('<div class="pagebreak"></div>')
    : '<p class="empty">No briefings on record for this range.</p>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(m.title || "DOOMSTADT")} study record</title>
<link rel="stylesheet" href="/style.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.png" type="image/png">
</head><body class="study">
<header class="study-header">
  <div class="caveat-strip">${esc(m.caveat || "")}</div>
  <h1>${esc(m.title || "DOOMSTADT")} <span class="study-sub">compiled record${range}</span></h1>
  <form class="study-filter no-print" method="get" action="/study">
    <label>From <input type="date" name="from" value="${esc(from || "")}"></label>
    <label>To <input type="date" name="to" value="${esc(to || "")}"></label>
    <button type="submit">Compile</button>
    <a href="/study">Everything</a>
    <a href="/">Dashboard</a>
  </form>
  <p class="no-print study-hint">Print this page for study notes; the layout is built for paper.</p>
</header>
${body}
</body></html>`;
}

export function startServer({ port } = {}) {
  const cfg = loadConfig();
  ensureDataDirs();
  const p = port || cfg.server?.port || 4676;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${p}`);
    const route = url.pathname;

    try {
      if (route === "/api/briefings" && req.method === "GET") {
        return json(res, 200, briefingIndex());
      }
      if (route.startsWith("/api/briefings/") && req.method === "GET") {
        const file = safeBriefingFile(decodeURIComponent(route.slice("/api/briefings/".length)));
        if (!file) return notFound(res, "Malformed briefing reference.");
        const b = loadBriefing(file);
        return b ? json(res, 200, b) : notFound(res, "The record holds no such briefing.");
      }
      if (route === "/api/ledger" && req.method === "GET") {
        return json(res, 200, loadLedger());
      }
      if (route === "/api/attention" && req.method === "GET") {
        return json(res, 200, attentionIndex(cfg));
      }
      if (route === "/api/status" && req.method === "GET") {
        return json(res, 200, statusPayload(cfg));
      }
      if (route === "/api/feedback" && req.method === "POST") {
        const body = JSON.parse((await readBody(req)) || "{}");
        if (!body.item_id || !["signal", "noise", "important"].includes(body.verdict)) {
          return json(res, 400, { error: "A verdict must be signal, noise, or important, and must name an item." });
        }
        addFeedback({
          date: localISODate(cfg.timezone),
          briefing: String(body.briefing || ""),
          item_id: String(body.item_id),
          headline: String(body.headline || "").slice(0, 200),
          verdict: body.verdict,
          note: String(body.note || "").slice(0, 500),
        });
        return json(res, 200, { ok: true, message: "Noted. The record adjusts." });
      }
      if (route === "/study" && req.method === "GET") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end(studyPage(cfg, url.searchParams.get("from"), url.searchParams.get("to")));
      }
      if (req.method === "GET") {
        return serveStatic(res, route === "/" ? "/index.html" : route);
      }
      return notFound(res);
    } catch (err) {
      return json(res, 500, { error: `The record could not be retrieved. ${err.message}` });
    }
  });

  // Localhost only. The record is private to the operator.
  server.listen(p, "127.0.0.1", () => {
    process.stdout.write(`DOOMSTADT dashboard holds at http://127.0.0.1:${p}\n`);
    process.stdout.write("Localhost only. The record does not leave this machine.\n");
  });
  return server;
}
