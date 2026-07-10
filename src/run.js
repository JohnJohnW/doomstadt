import { loadApiKey, loadConfig, modelFor, searchBudgetFor } from "./config.js";
import {
  ApiFailure,
  describeApiError,
  estimateCostUSD,
  makeClient,
  runCollectPass,
  runStructurePass,
} from "./anthropic.js";
import { collectFeedItems } from "./feeds.js";
import { applyLedgerUpdates, digestLedger, loadLedger, saveLedger } from "./ledger.js";
import {
  BRIEFING_SCHEMA,
  CHALLENGE_SYSTEM,
  SYSTEM_CORE,
  buildCollectPrompt,
  buildStructurePrompt,
} from "./prompts.js";
import { briefingToMarkdown } from "./render.js";
import {
  buildCoverageDigest,
  buildFeedbackDigest,
  buildPeriodDigest,
  monthSpendUSD,
  recordRun,
  saveBriefing,
} from "./store.js";
import { specimenBriefing } from "./demo.js";
import { daysAgoISO, ensureDataDirs, localISODate, sanitizeVoice, usd } from "./util.js";

function say(line) {
  process.stdout.write(line + "\n");
}

class Declined extends Error {}

function guardBudget(cfg, today, force) {
  const ceiling = cfg.budget?.monthlyUSD ?? 15;
  const spent = monthSpendUSD(today);
  if (spent >= ceiling && !force) {
    throw new Declined(
      `Month-to-date estimated spend is ${usd(spent)}, at or over the configured ceiling of ${usd(ceiling)}. ` +
        `The run was declined, not failed. Raise budget.monthlyUSD in doomstadt.config.json, or run once with --force.`
    );
  }
  return { spent, ceiling };
}

async function buildContext(cfg, cadence, today) {
  const ctx = {
    date: today,
    maxSearches: searchBudgetFor(cfg, cadence),
    ledgerDigest: digestLedger(loadLedger()),
    feedbackDigest: buildFeedbackDigest({ decayDays: cfg.feedback?.decayDays ?? 60, today }),
  };

  if (cadence === "daily") {
    say("Confirming sources.");
    const { items, failures, sourceCount } = await collectFeedItems(cfg);
    ctx.feedItems = items;
    ctx.feedFailures = failures;
    const answered = sourceCount - failures.length;
    say(
      `${answered} of ${sourceCount} sources answered with ${items.length} candidate items.` +
        (failures.length ? ` Silent: ${failures.map((f) => f.name).join("; ")}. Their absence is noted.` : "")
    );
    ctx.coverageDigest = buildCoverageDigest({ max: 8 });
  } else if (cadence === "weekly") {
    ctx.periodDigest = buildPeriodDigest({
      sinceDate: daysAgoISO(cfg.timezone, 8),
      cadences: ["daily"],
    });
    if (!ctx.periodDigest) {
      say("No daily material on record for the week. The weekly will collect fresh, within its small search budget.");
    }
  } else {
    ctx.periodDigest = buildPeriodDigest({
      sinceDate: daysAgoISO(cfg.timezone, 32),
      cadences: ["daily", "weekly"],
    });
    if (!ctx.periodDigest) {
      say("No stored material for the month. The review will be built from searches alone, which is thinner than it should be.");
    }
  }
  return ctx;
}

export async function runBriefing(cadence, { dryRun = false, force = false } = {}) {
  const cfg = loadConfig();
  ensureDataDirs();
  const today = localISODate(cfg.timezone);
  const model = modelFor(cfg, cadence);
  const started = Date.now();

  say(`DOOMSTADT. ${cadence.charAt(0).toUpperCase() + cadence.slice(1)} collection begins for ${today}.`);

  if (dryRun) {
    return finishRun(cfg, {
      cadence,
      today,
      model: "specimen",
      briefing: specimenBriefing(cadence, today),
      usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 },
      costUSD: 0,
      started,
      dryRun: true,
    });
  }

  const { spent, ceiling } = guardBudget(cfg, today, force);
  if (spent > 0) say(`Month-to-date spend ${usd(spent)} of ${usd(ceiling)}.`);

  const apiKey = loadApiKey();
  if (!apiKey) {
    throw new Declined(
      "No API key found. Set ANTHROPIC_API_KEY in the environment or in .env (see .env.example). Doom does not collect on credit."
    );
  }
  const client = makeClient(apiKey);

  const ctx = await buildContext(cfg, cadence, today);

  say(`Collection pass running on ${model}. Search budget ${ctx.maxSearches}.`);
  const collect = await runCollectPass(client, {
    cfg,
    model,
    system: SYSTEM_CORE,
    prompt: buildCollectPrompt(cfg, cadence, ctx),
    maxSearches: ctx.maxSearches,
  });
  if (collect.truncated) {
    say("The draft hit the output ceiling and was truncated. The challenge pass will keep only complete items.");
  }

  say("Collection complete. Subjecting the draft to challenge.");
  const structured = await runStructurePass(client, {
    model,
    system: CHALLENGE_SYSTEM,
    prompt: buildStructurePrompt(cadence, today, collect.text, collect.truncated),
    schema: BRIEFING_SCHEMA,
  });

  const usage = {
    input_tokens: collect.usage.input_tokens + structured.usage.input_tokens,
    output_tokens: collect.usage.output_tokens + structured.usage.output_tokens,
    cache_read_input_tokens: collect.usage.cache_read_input_tokens + structured.usage.cache_read_input_tokens,
    cache_creation_input_tokens: collect.usage.cache_creation_input_tokens + structured.usage.cache_creation_input_tokens,
    searches: collect.usage.searches + structured.usage.searches,
  };
  const costUSD = estimateCostUSD(model, usage);

  return finishRun(cfg, { cadence, today, model, briefing: structured.briefing, usage, costUSD, started, dryRun: false });
}

function finishRun(cfg, { cadence, today, model, briefing, usage, costUSD, started, dryRun }) {
  const dashCounter = { count: 0 };
  const clean = sanitizeVoice(briefing, dashCounter);
  if (dashCounter.count > 0) {
    say(`${dashCounter.count} forbidden dashes were corrected. The standard held.`);
  }

  clean.meta = {
    date: today,
    cadence,
    model,
    generated_at: new Date().toISOString(),
    usage,
    costUSD: Number(costUSD.toFixed(4)),
    demo: dryRun || undefined,
  };

  const markdown = briefingToMarkdown(cfg, {
    date: today,
    cadence,
    briefing: clean,
    meta: { model, usage, costUSD, demo: dryRun },
  });
  const files = saveBriefing(today, cadence, clean, markdown);

  const ledger = applyLedgerUpdates(loadLedger(), clean.ledger_updates, today);
  saveLedger(ledger);

  recordRun({
    date: today,
    cadence,
    model,
    ok: true,
    dry_run: dryRun || undefined,
    usage,
    costUSD: Number(costUSD.toFixed(4)),
    briefing_file: files.json,
    duration_ms: Date.now() - started,
  });

  const itemCount = clean.items?.length ?? 0;
  say(
    itemCount > 0
      ? `The briefing stands. ${itemCount} item${itemCount === 1 ? "" : "s"} met the standard.`
      : "Nothing met the standard this period. Silence after checking is a finding, and it was recorded as one."
  );
  say(`Written: data/briefings/${files.md}`);
  if (!dryRun) {
    say(`This run: ${usage.searches} searches, estimated ${usd(costUSD)}. Month to date: ${usd(monthSpendUSD(today))}.`);
  } else {
    say("Specimen run. No API was consulted, no money was spent, and the briefing says so on its face.");
  }
  return files;
}

export async function safeRunBriefing(cadence, opts) {
  const started = Date.now();
  try {
    return await runBriefing(cadence, opts);
  } catch (err) {
    if (err instanceof Declined) {
      say(err.message);
      process.exitCode = 2;
      return null;
    }
    const description = describeApiError(err);
    say(`The ${cadence} briefing could not be completed. ${description}`);
    try {
      const cfg = loadConfig();
      recordRun({
        date: localISODate(cfg.timezone),
        cadence,
        ok: false,
        error: description,
        duration_ms: Date.now() - started,
      });
    } catch {
      // If even the run log cannot be written, the console message stands alone.
    }
    process.exitCode = 1;
    return null;
  }
}
