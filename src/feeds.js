import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { CACHE_DIR, readJSON, writeJSON } from "./util.js";

const FEED_CACHE = path.join(CACHE_DIR, "feeds.json");
const FETCH_TIMEOUT_MS = 15000;
const USER_AGENT = "Doomstadt/0.1 (personal OSINT digest; polls feeds at most a few times per day)";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

function text(node) {
  if (node == null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (typeof node === "object") {
    if (typeof node["#text"] === "string" || typeof node["#text"] === "number") {
      return String(node["#text"]);
    }
    if (typeof node["@_href"] === "string") return node["@_href"];
  }
  return "";
}

function asArray(x) {
  if (x == null) return [];
  return Array.isArray(x) ? x : [x];
}

function atomLink(entry) {
  for (const l of asArray(entry.link)) {
    if (typeof l === "string") return l;
    if (l["@_rel"] == null || l["@_rel"] === "alternate") return l["@_href"] || "";
  }
  return text(entry.link);
}

// Parses both RSS 2.0 and Atom. Returns [{title, link, published}].
export function parseFeed(xml) {
  const doc = parser.parse(xml);
  const items = [];
  const channel = doc?.rss?.channel;
  if (channel) {
    for (const item of asArray(channel.item)) {
      items.push({
        title: text(item.title).trim(),
        link: text(item.link).trim() || text(item.guid).trim(),
        published: text(item.pubDate).trim(),
      });
    }
    return items;
  }
  const feed = doc?.feed;
  if (feed) {
    for (const entry of asArray(feed.entry)) {
      items.push({
        title: text(entry.title).trim(),
        link: atomLink(entry).trim(),
        published: (text(entry.published) || text(entry.updated)).trim(),
      });
    }
    return items;
  }
  throw new Error("not a recognisable RSS or Atom document");
}

async function fetchOne(source, cache) {
  const cached = cache[source.url] || {};
  const headers = { "user-agent": USER_AGENT, accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" };
  if (cached.etag) headers["if-none-match"] = cached.etag;
  if (cached.lastModified) headers["if-modified-since"] = cached.lastModified;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(source.url, { headers, signal: controller.signal, redirect: "follow" });
    if (res.status === 304 && cached.items) {
      return { ok: true, notModified: true, items: cached.items };
    }
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    const xml = await res.text();
    const items = parseFeed(xml).slice(0, 30);
    cache[source.url] = {
      etag: res.headers.get("etag") || undefined,
      lastModified: res.headers.get("last-modified") || undefined,
      fetchedAt: new Date().toISOString(),
      items,
    };
    return { ok: true, notModified: false, items };
  } catch (err) {
    const reason = err?.name === "AbortError" ? "timed out" : err?.message || String(err);
    return { ok: false, error: reason };
  } finally {
    clearTimeout(timer);
  }
}

// Fetches all configured feeds concurrently. Never throws: dead feeds are
// reported in the result so the run can note their absence and continue.
export async function collectFeedItems(cfg, { windowHours } = {}) {
  const sources = cfg.feeds?.sources || [];
  const maxPerSource = cfg.feeds?.maxItemsPerSource ?? 8;
  const window = (windowHours ?? cfg.feeds?.windowHoursDaily ?? 48) * 60 * 60 * 1000;
  const cutoff = Date.now() - window;

  const cache = readJSON(FEED_CACHE, {});
  const results = await Promise.all(sources.map((s) => fetchOne(s, cache)));
  writeJSON(FEED_CACHE, cache);

  const items = [];
  const failures = [];
  results.forEach((res, i) => {
    const source = sources[i];
    if (!res.ok) {
      failures.push({ name: source.name, error: res.error });
      return;
    }
    let kept = 0;
    for (const item of res.items) {
      if (!item.title || !item.link) continue;
      const ts = Date.parse(item.published);
      // Items without a parseable date are kept: better to over-collect than
      // silently drop a live source whose feed omits timestamps.
      if (!Number.isNaN(ts) && ts < cutoff) continue;
      items.push({
        source: source.name,
        stance: source.stance,
        weight: source.weight ?? 1,
        title: item.title,
        link: item.link,
        published: item.published || "undated",
      });
      kept += 1;
      if (kept >= maxPerSource) break;
    }
  });

  items.sort((a, b) => (b.weight || 0) - (a.weight || 0));
  return { items, failures, sourceCount: sources.length };
}

// Diagnostic used by `doomstadt feeds`.
export async function checkFeeds(cfg) {
  const sources = cfg.feeds?.sources || [];
  const cache = {};
  const results = await Promise.all(sources.map((s) => fetchOne(s, cache)));
  return sources.map((s, i) => ({
    name: s.name,
    stance: s.stance,
    url: s.url,
    ok: results[i].ok,
    detail: results[i].ok ? `${results[i].items.length} items` : results[i].error,
  }));
}
