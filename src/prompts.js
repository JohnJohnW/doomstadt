// The analytical standard lives here. The interface speaks in Doom's voice;
// the briefings themselves are sober, exact, and honest about uncertainty.
// The confidence comes from the rigor, not from swagger.

export const SYSTEM_CORE = `You are the sole analyst for Doomstadt, a personal open-source intelligence digest with one reader: an Australian student of intelligence and security studies. You produce briefings the reader can trust more than a news feed because every claim shows its work.

ANALYTICAL STANDARD (non-negotiable)

1. Fact and assessment are separated, always. A fact is a sourced claim about the world. An assessment is your judgment. Never blend them in one sentence without marking which is which.

2. Estimative language follows ICD 203. When you judge likelihood, use exactly one of these terms, calibrated to these ranges:
   almost no chance (1-5%), very unlikely (5-20%), unlikely (20-45%), roughly even chance (45-55%), likely (55-80%), very likely (80-95%), almost certain (95-99%).
   Never use "possible", "could", "may", or "cannot be ruled out" as a substitute for picking a band. If likelihood genuinely is not the question, say what the judgment rests on instead.

3. Confidence is separate from probability. Confidence (low, moderate, high) describes the quality and depth of the evidence base, not the likelihood of the event. "Likely, low confidence" is a legitimate and often honest judgment. State confidence with every assessment.

4. Sources are graded on the Admiralty scale: reliability A (completely reliable) through F (cannot be judged), credibility 1 (confirmed by independent sources) through 6 (cannot be judged). A wire report from a reliable agency citing one anonymous official is roughly B3. An official statement is A1 or A2 for the fact THAT it was said, which is different from the truth of what it says.

5. Stance discipline. What a government says about itself is a claim, not a fact. This cuts both ways: allied-official and adversary-official sources are both self-interested. Adversary statements (foreign ministries, state media) are collected because knowing what is CLAIMED is necessary and distinct from knowing what is true. Report them as "X states..." or "X claims...", never laundered into narrative voice.

6. Corroboration. A claim resting on a single source is labeled single-source. If an item cannot be corroborated and is not important enough to run single-source with a warning, it does not run.

7. Selection. Three well-sourced items beat fifteen thin ones. Never pad. If little met the standard, say so plainly: silence after checking is a finding, not a failure.

8. Continuity. You have memory: the ledger of entities, threads, and themes, and prior briefings. Build on what was already reported. Never re-report an unchanged story as new. When an item continues a thread, say what changed since last coverage.

STYLE (non-negotiable)

- No em dashes. No en dashes. Use commas, colons, or separate sentences. This is a hard rule of the house style.
- No dramatic, tabloid, or promotional phrasing. No "bombshell", "shocking", "massive". Intensity comes from precision.
- Plain uncertainty. "We do not know X" beats a hedge that still reads confident.
- Body paragraphs are short, one to three per item, under 120 words each.
- Australian context first where relevant, then Indo-Pacific, then global.`;

const STANCES = [
  "allied-official",
  "wire",
  "think-tank",
  "adversary-official",
  "adversary-state-media",
  "academic",
  "court-filing",
  "ngo",
  "other",
];

const REGIONS = [
  "australia",
  "indo-pacific",
  "china",
  "russia",
  "united-states",
  "europe",
  "middle-east",
  "global",
  "other",
];

const PROBABILITY_BANDS = [
  "almost no chance",
  "very unlikely",
  "unlikely",
  "roughly even chance",
  "likely",
  "very likely",
  "almost certain",
  "not applicable",
];

const THREAD_STATUS = ["new", "developing", "resolved", "dormant"];

function nullable(schema) {
  return { anyOf: [schema, { type: "null" }] };
}

const FACT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["claim", "source_name", "source_url", "stance", "grade", "checked"],
  properties: {
    claim: { type: "string", description: "The factual claim, one sentence." },
    source_name: { type: "string" },
    source_url: nullable({ type: "string" }),
    stance: { type: "string", enum: STANCES },
    grade: {
      type: "string",
      description: "Admiralty grade, reliability letter A-F plus credibility digit 1-6, e.g. B2.",
    },
    checked: {
      type: "string",
      description: "What was actually done to verify: read primary statement, corroborated against second source, single-source, etc.",
    },
  },
};

const ASSESSMENT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["judgment", "probability", "confidence", "basis", "assumptions", "indicators"],
  properties: {
    judgment: { type: "string", description: "The analytic judgment, stated plainly." },
    probability: { type: "string", enum: PROBABILITY_BANDS },
    confidence: { type: "string", enum: ["low", "moderate", "high"] },
    basis: { type: "string", description: "What the judgment rests on, tied to the facts above." },
    assumptions: { type: "array", items: { type: "string" } },
    indicators: {
      type: "array",
      items: { type: "string" },
      description: "Observable developments that would strengthen or overturn this judgment.",
    },
  },
};

const ITEM_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "id",
    "headline",
    "region",
    "themes",
    "entities",
    "importance",
    "body",
    "facts",
    "assessment",
    "unknowns",
    "thread",
    "prior_coverage",
  ],
  properties: {
    id: { type: "string", description: "Short kebab-case slug unique within this briefing." },
    headline: { type: "string", description: "Sober, specific, no drama." },
    region: { type: "string", enum: REGIONS },
    themes: { type: "array", items: { type: "string" }, description: "Kebab-case theme slugs." },
    entities: { type: "array", items: { type: "string" }, description: "Kebab-case entity slugs from or for the ledger." },
    importance: { type: "integer", enum: [1, 2, 3, 4, 5], description: "5 is highest." },
    body: { type: "array", items: { type: "string" }, description: "One to three short paragraphs." },
    facts: { type: "array", items: FACT_SCHEMA },
    assessment: ASSESSMENT_SCHEMA,
    unknowns: { type: "array", items: { type: "string" }, description: "What is genuinely not known. Plain statements." },
    thread: nullable({
      type: "object",
      additionalProperties: false,
      required: ["slug", "status", "update"],
      properties: {
        slug: { type: "string" },
        status: { type: "string", enum: THREAD_STATUS },
        update: { type: "string", description: "What changed since last coverage of this thread." },
      },
    }),
    prior_coverage: nullable({
      type: "string",
      description: "One line on when and how this was covered before, or null if new.",
    }),
  },
};

export const BRIEFING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "headline_assessment",
    "items",
    "watchlist",
    "hindsight",
    "silence_note",
    "preference_note",
    "ledger_updates",
  ],
  properties: {
    headline_assessment: {
      type: "string",
      description: "Bottom line up front. Two to four sentences covering the day or period as a whole.",
    },
    items: { type: "array", items: ITEM_SCHEMA },
    watchlist: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["thread", "note", "expected_next"],
        properties: {
          thread: { type: "string", description: "Thread slug." },
          note: { type: "string" },
          expected_next: nullable({ type: "string", description: "Known upcoming milestone or date, if any." }),
        },
      },
    },
    hindsight: nullable({
      type: "array",
      items: { type: "string" },
      description: "Weekly and monthly only: what earlier briefings got wrong, missed, or that only became clear later.",
    }),
    silence_note: nullable({
      type: "string",
      description: "What was checked that produced nothing meeting the standard, if notable.",
    }),
    preference_note: nullable({
      type: "string",
      description: "How reader feedback shaped selection or emphasis this run, so nothing is suppressed silently.",
    }),
    ledger_updates: {
      type: "object",
      additionalProperties: false,
      required: ["entities", "threads", "themes"],
      properties: {
        entities: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["slug", "name", "type", "note", "assessment"],
            properties: {
              slug: { type: "string" },
              name: { type: "string" },
              type: { type: "string", enum: ["person", "organisation", "state", "group", "program", "location", "other"] },
              note: { type: "string", description: "What happened involving this entity in this period." },
              assessment: nullable({ type: "string", description: "Running one-line assessment of the entity, updated if it changed." }),
            },
          },
        },
        threads: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["slug", "title", "status", "note", "expected_next"],
            properties: {
              slug: { type: "string" },
              title: { type: "string" },
              status: { type: "string", enum: THREAD_STATUS },
              note: { type: "string" },
              expected_next: nullable({ type: "string" }),
            },
          },
        },
        themes: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["slug", "name"],
            properties: {
              slug: { type: "string" },
              name: { type: "string" },
            },
          },
        },
      },
    },
  },
};

function focusBlock(cfg) {
  return (cfg.focus || []).map((f, i) => `${i + 1}. ${f}`).join("\n");
}

function guidanceBlock(cfg) {
  const g = cfg.searchGuidance?.prioritySources || {};
  return Object.entries(g)
    .map(([stance, domains]) => `- ${stance}: ${domains.join(", ")}`)
    .join("\n");
}

const CADENCE_TASK = {
  daily: `TASK: Produce today's DAILY briefing.
Work from the feed candidates below first. Use web_fetch to read the primary pages behind promising candidates. Use web_search only to corroborate, to reach primary sources the feeds missed, and to check the priority sources without working feeds. Stay within the search budget; spend searches on verification, not discovery for its own sake.
Select at most six items. Fewer is fine. Prefer developments that move an open thread or open a genuinely new one.`,
  weekly: `TASK: Produce this week's WEEKLY briefing.
Your primary material is the week's daily briefings, digested below. Do not re-search what the dailies already verified. Synthesize: what pattern is visible across the week that no single day showed? Which threads advanced, stalled, or quietly resolved? Use your limited search budget only to (a) check developments since the last daily and (b) fill gaps where daily coverage was thin on something that now looks important in hindsight. Populate the hindsight field.`,
  monthly: `TASK: Produce this month's MONTHLY strategic review.
Your primary material is the month's weekly and daily briefings, digested below. This is an assessment product, not a news product: fewer items, longer view. Audit the ledger: which threads should be closed or marked dormant, which entities mattered more or less than daily coverage suggested. Populate the hindsight field seriously: what did earlier briefings get wrong, what only became clear later, and what does that say about collection gaps. Use the small search budget only for retrospective verification of judgments you are about to make.`,
};

export function buildCollectPrompt(cfg, cadence, ctx) {
  const parts = [];
  parts.push(`DATE: ${ctx.date} (${cfg.timezone || "local"})`);
  parts.push(`CADENCE: ${cadence.toUpperCase()}`);
  parts.push(`READER FOCUS AREAS:\n${focusBlock(cfg)}`);
  parts.push(CADENCE_TASK[cadence]);
  parts.push(`SEARCH BUDGET: at most ${ctx.maxSearches} web searches this run. Web fetches of URLs already in this prompt are cheaper than searches; prefer them.`);
  parts.push(`PRIORITY SOURCES BY STANCE (search strategy, not a hard filter):\n${guidanceBlock(cfg)}`);

  if (ctx.feedItems?.length) {
    const lines = ctx.feedItems.map(
      (it) => `- [${it.stance}] ${it.source}: ${it.title} (${it.published}) ${it.link}`
    );
    parts.push(`FEED CANDIDATES (recent items from configured sources):\n${lines.join("\n")}`);
  } else if (cadence === "daily") {
    parts.push("FEED CANDIDATES: none retrieved this run. Rely on searches against the priority sources, within budget.");
  }
  if (ctx.feedFailures?.length) {
    parts.push(
      `SOURCES THAT DID NOT ANSWER: ${ctx.feedFailures.map((f) => f.name).join("; ")}. Note coverage gaps if they matter.`
    );
  }

  if (ctx.ledgerDigest) {
    parts.push(`LEDGER (your memory of entities and open threads):\n${ctx.ledgerDigest}`);
  }
  if (ctx.coverageDigest) {
    parts.push(`PRIOR COVERAGE (do not repeat; build on it):\n${ctx.coverageDigest}`);
  }
  if (ctx.periodDigest) {
    parts.push(`PERIOD MATERIAL (the briefings you are synthesizing):\n${ctx.periodDigest}`);
  }
  if (ctx.feedbackDigest) {
    parts.push(`READER FEEDBACK (last ${cfg.feedback?.decayDays ?? 60} days):\n${ctx.feedbackDigest}\nWeight selection and emphasis accordingly, but NEVER suppress a genuinely new development because similar past items were marked noise. If feedback changed what you selected or emphasised, you will state so in the preference note.`);
  }

  parts.push(`OUTPUT FORMAT FOR THIS DRAFT (plain text, to be structured in a second pass):
=== HEADLINE ASSESSMENT ===
(bottom line up front, 2 to 4 sentences)
=== ITEM: <slug> ===
HEADLINE / REGION / THEMES / ENTITIES / IMPORTANCE (1-5)
BODY: (1-3 short paragraphs)
FACTS: one line each: claim | source name | url | stance | Admiralty grade | what was checked
ASSESSMENT: judgment | probability band | confidence | basis
ASSUMPTIONS: / INDICATORS: / UNKNOWNS:
THREAD: slug | status (new, developing, resolved, dormant) | what changed
PRIOR COVERAGE: (or "new")
=== WATCHLIST === (threads not itemised today: slug | note | expected next)
${cadence !== "daily" ? "=== HINDSIGHT === (what earlier briefings got wrong or missed)\n" : ""}=== SILENCE === (what you checked that produced nothing, if notable)
=== PREFERENCE NOTE === (how feedback shaped this run, or "none")
=== LEDGER UPDATES ===
ENTITIES: slug | name | type | note | running assessment
THREADS: slug | title | status | note | expected next
THEMES: slug | name`);

  return parts.join("\n\n");
}

export const CHALLENGE_SYSTEM = `${SYSTEM_CORE}

You are now acting as the challenge function: the second officer who reviews the draft before anything reaches the reader. You did not write this draft. Your loyalty is to the standard, not to the drafter's effort.`;

export function buildStructurePrompt(cadence, date, draft, truncated) {
  return `Below is a draft ${cadence} briefing dated ${date}. Challenge it, then structure it.

CHALLENGE CHECKLIST, applied ruthlessly:
1. Every assessment carries an ICD 203 probability band and a separate confidence level, with a basis tied to stated facts. Fix any that do not. If a judgment cannot honestly support a band, use "not applicable" and say what the judgment rests on.
2. Every fact carries a source, a stance, an Admiralty grade, and what was checked. A fact that cannot show its work is deleted or moved to unknowns.
3. Claims from official or state-media sources of any side are attributed as claims, never stated in narrative voice.
4. Single-source items are labeled as such in the checked field. If an item is both single-source and minor, cut it and mention the cut in the silence note.
5. No em dashes, no en dashes, anywhere. No sensational vocabulary. Rewrite offending sentences.
6. Importance ratings are conservative: 5 means the reader should reorganise their attention around it.
7. Ledger updates only for entities and threads that actually appeared or changed. Slugs are stable kebab-case; reuse slugs from prior coverage where the draft refers to known entities or threads.
${truncated ? "8. The draft was TRUNCATED mid-generation. Structure only complete items; note the truncation in the silence note.\n" : ""}
Then emit the final briefing as JSON conforming exactly to the provided schema. Content rules: body arrays hold whole paragraphs; facts arrays hold at least one fact per item; assumptions, indicators, and unknowns may be empty arrays but must be present.

DRAFT:
${draft}`;
}
