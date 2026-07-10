// Specimen data. Everything produced here is clearly flagged as demonstration
// material: it exercises the pipeline, the ledger, and the dashboard without
// consulting the API or asserting anything about the actual world.
// Source URLs are deliberately null; inventing links would violate the standard.

import { applyLedgerUpdates, loadLedger, saveLedger } from "./ledger.js";
import { briefingToMarkdown } from "./render.js";
import { recordRun, saveBriefing, addFeedback } from "./store.js";
import { ensureDataDirs, localISODate } from "./util.js";
import { loadConfig } from "./config.js";

const POOL = [
  {
    id: "aukus-milestone",
    headline: "Specimen: submarine program reports scheduled milestone",
    region: "australia",
    themes: ["aukus", "defence-industry"],
    entities: ["defence-australia", "aukus-program"],
    thread: { slug: "aukus-optimal-pathway", title: "AUKUS optimal pathway delivery", status: "developing" },
    body: [
      "This is specimen content. In a live run this item would summarise an announced milestone in the trilateral submarine program, sourced to the announcing department and corroborated against a second outlet.",
    ],
    fact: {
      claim: "A program milestone was announced on the record (specimen).",
      source_name: "Defence media release (specimen)",
      stance: "allied-official",
      grade: "A2",
      checked: "read primary statement; corroborated against one wire report",
    },
    assessment: {
      judgment: "Specimen judgment: the announced schedule is likely to hold through the next reporting period.",
      probability: "likely",
      confidence: "moderate",
      basis: "Specimen basis tied to the facts above.",
    },
    watch: "Next quarterly program update expected.",
  },
  {
    id: "scs-incident-pattern",
    headline: "Specimen: coast guard activity continues near contested shoal",
    region: "indo-pacific",
    themes: ["south-china-sea", "grey-zone"],
    entities: ["china-coast-guard", "philippines"],
    thread: { slug: "scs-resupply-interference", title: "Interference with resupply missions", status: "developing" },
    body: [
      "Specimen content. A live item here would log the latest incident, compare it to the running pattern in the ledger, and separate the claims of each side.",
    ],
    fact: {
      claim: "Both sides published conflicting accounts of an at-sea encounter (specimen).",
      source_name: "Competing official statements (specimen)",
      stance: "adversary-official",
      grade: "B3",
      checked: "both statements read; independent imagery not available; single-source on specifics",
    },
    assessment: {
      judgment: "Specimen judgment: incident tempo is very likely to continue at the current rate.",
      probability: "very likely",
      confidence: "moderate",
      basis: "Specimen pattern basis.",
    },
    watch: "Next scheduled resupply window.",
  },
  {
    id: "cyber-advisory",
    headline: "Specimen: joint advisory names critical infrastructure intrusion set",
    region: "australia",
    themes: ["cyber", "critical-infrastructure"],
    entities: ["acsc", "cisa"],
    thread: { slug: "ci-prepositioning", title: "Prepositioning against critical infrastructure", status: "developing" },
    body: [
      "Specimen content. A live item would summarise the advisory, grade it as an official technical claim, and note what independent researchers have confirmed.",
    ],
    fact: {
      claim: "A joint advisory attributed intrusion activity to a named actor (specimen).",
      source_name: "Joint cyber advisory (specimen)",
      stance: "allied-official",
      grade: "B2",
      checked: "advisory read in full; vendor corroboration noted",
    },
    assessment: {
      judgment: "Specimen judgment: further advisories in this series are likely this quarter.",
      probability: "likely",
      confidence: "high",
      basis: "Specimen basis.",
    },
    watch: "Vendor telemetry reports.",
  },
  {
    id: "pjcis-review",
    headline: "Specimen: parliamentary committee takes evidence on intelligence bill",
    region: "australia",
    themes: ["oversight", "legislation"],
    entities: ["pjcis"],
    thread: { slug: "pjcis-current-review", title: "PJCIS review of intelligence legislation", status: "developing" },
    body: [
      "Specimen content. A live item would summarise the hearing, quote the transcript as the primary source, and track the reporting deadline in the watchlist.",
    ],
    fact: {
      claim: "The committee took public evidence (specimen).",
      source_name: "Hansard transcript (specimen)",
      stance: "allied-official",
      grade: "A1",
      checked: "transcript is the primary record",
    },
    assessment: {
      judgment: "Specimen judgment: the committee is likely to report within its stated window.",
      probability: "likely",
      confidence: "moderate",
      basis: "Specimen basis.",
    },
    watch: "Report tabling date.",
  },
  {
    id: "pacific-diplomacy",
    headline: "Specimen: competing infrastructure offers in the Pacific",
    region: "indo-pacific",
    themes: ["pacific", "influence"],
    entities: ["pacific-islands-forum", "china-mfa"],
    thread: { slug: "pacific-security-agreements", title: "Pacific security and infrastructure agreements", status: "developing" },
    body: [
      "Specimen content. A live item would state what each government announced, what remains unsigned, and what is claimed versus documented.",
    ],
    fact: {
      claim: "A memorandum of understanding was announced without published text (specimen).",
      source_name: "Foreign ministry statement (specimen)",
      stance: "adversary-official",
      grade: "B4",
      checked: "claim only; text not released; treated as claim",
    },
    assessment: {
      judgment: "Specimen judgment: publication of the full text within the month is unlikely.",
      probability: "unlikely",
      confidence: "low",
      basis: "Specimen basis.",
    },
    watch: "Whether the text is published.",
  },
  {
    id: "espionage-case",
    headline: "Specimen: court filing details tradecraft in espionage prosecution",
    region: "united-states",
    themes: ["counterintelligence", "espionage-cases"],
    entities: ["doj"],
    thread: { slug: "espionage-prosecutions", title: "Espionage prosecutions of note", status: "new" },
    body: [
      "Specimen content. A live item would cite the indictment directly: court filings are among the few adversarial documents where claims are tested under rules.",
    ],
    fact: {
      claim: "An indictment was unsealed describing recruitment tradecraft (specimen).",
      source_name: "Court filing (specimen)",
      stance: "court-filing",
      grade: "B1",
      checked: "filing read directly",
    },
    assessment: {
      judgment: "Specimen judgment: superseding charges are a roughly even chance.",
      probability: "roughly even chance",
      confidence: "low",
      basis: "Specimen basis.",
    },
    watch: "Next hearing date.",
  },
];

function pick(pool, dayIndex, count) {
  const out = [];
  for (let i = 0; i < count; i++) out.push(pool[(dayIndex + i * 2) % pool.length]);
  return [...new Set(out)];
}

function toItem(t, dayIndex) {
  return {
    id: t.id,
    headline: t.headline,
    region: t.region,
    themes: t.themes,
    entities: t.entities,
    importance: ((dayIndex + t.id.length) % 3) + 2,
    body: t.body,
    facts: [{ ...t.fact, source_url: null }],
    assessment: {
      judgment: t.assessment.judgment,
      probability: t.assessment.probability,
      confidence: t.assessment.confidence,
      basis: t.assessment.basis,
      assumptions: ["Specimen assumption recorded for format demonstration."],
      indicators: [t.watch],
    },
    unknowns: ["Specimen unknown: what a live run could not establish would be stated here."],
    thread: { slug: t.thread.slug, status: t.thread.status, update: "Specimen thread update for this date." },
    prior_coverage: dayIndex > 0 ? "Covered in earlier specimen briefings." : null,
  };
}

export function specimenBriefing(cadence, date, dayIndex = 0) {
  const count = cadence === "daily" ? 3 + (dayIndex % 2) : 4;
  const items = pick(POOL, dayIndex, count).map((t) => toItem(t, dayIndex));
  return {
    headline_assessment:
      "Specimen briefing. This document demonstrates the format and the dashboard; it asserts nothing about the actual world. A live run replaces every line of it with sourced, graded reporting.",
    items,
    watchlist: [
      { thread: "aukus-optimal-pathway", note: "Specimen watch entry.", expected_next: "Next quarterly update" },
      { thread: "pjcis-current-review", note: "Specimen watch entry.", expected_next: null },
    ],
    hindsight:
      cadence === "daily"
        ? null
        : ["Specimen hindsight: a live weekly or monthly would state here what earlier coverage got wrong or missed."],
    silence_note: "Specimen note: checks that produced nothing would be recorded here.",
    preference_note: null,
    ledger_updates: {
      entities: items.flatMap((it) =>
        it.entities.map((slug) => ({
          slug,
          name: slug
            .split("-")
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" "),
          type: "organisation",
          note: `Appeared in specimen item ${it.id}.`,
          assessment: null,
        }))
      ),
      threads: items
        .filter((it) => it.thread)
        .map((it) => {
          const t = POOL.find((p) => p.id === it.id)?.thread;
          return { slug: it.thread.slug, title: t?.title || it.thread.slug, status: it.thread.status, note: it.thread.update, expected_next: null };
        }),
      themes: [...new Set(items.flatMap((it) => it.themes))].map((slug) => ({
        slug,
        name: slug
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" "),
      })),
    },
  };
}

// Seeds two weeks of specimen record: dailies, two weeklies, ledger, feedback.
export function seedDemo() {
  const cfg = loadConfig();
  ensureDataDirs();
  let ledger = loadLedger();
  const today = new Date();
  let written = 0;

  for (let back = 13; back >= 0; back--) {
    const d = new Date(today.getTime() - back * 24 * 60 * 60 * 1000);
    const date = localISODate(cfg.timezone, d);
    const dow = d.getDay();
    const cadences = [["daily", 13 - back]];
    if (dow === 1) cadences.push(["weekly", 13 - back]);

    for (const [cadence, dayIndex] of cadences) {
      const briefing = specimenBriefing(cadence, date, dayIndex);
      briefing.meta = {
        date,
        cadence,
        model: "specimen",
        generated_at: new Date().toISOString(),
        usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 },
        costUSD: 0,
        demo: true,
      };
      const md = briefingToMarkdown(cfg, {
        date,
        cadence,
        briefing,
        meta: { model: "specimen", usage: briefing.meta.usage, costUSD: 0, demo: true },
      });
      saveBriefing(date, cadence, briefing, md);
      ledger = applyLedgerUpdates(ledger, briefing.ledger_updates, date);
      recordRun({ date, cadence, model: "specimen", ok: true, dry_run: true, usage: briefing.meta.usage, costUSD: 0, briefing_file: `${date}.${cadence}.json`, duration_ms: 0 });
      written += 1;
    }
  }
  saveLedger(ledger);

  addFeedback({
    date: localISODate(cfg.timezone),
    briefing: "specimen",
    item_id: "pacific-diplomacy",
    headline: "Specimen: competing infrastructure offers in the Pacific",
    verdict: "important",
    note: "Specimen feedback entry.",
  });

  return written;
}
