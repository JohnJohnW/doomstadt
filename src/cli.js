import fs from "node:fs";
import path from "node:path";
import { loadConfig } from "./config.js";
import { safeRunBriefing } from "./run.js";
import { checkFeeds } from "./feeds.js";
import { seedDemo } from "./demo.js";
import { listBriefings, loadRuns, monthSpendUSD } from "./store.js";
import { BRIEFINGS_DIR, ensureDataDirs, localISODate, usd } from "./util.js";

const HELP = `DOOMSTADT. Certainty is earned.

Usage: doomstadt <command> [options]

  daily | weekly | monthly   Run a briefing.
      --dry-run              Produce a specimen briefing. No API, no cost.
      --force                Override the monthly budget ceiling once.
  serve [--port N]           Serve the dashboard (default port from config).
  status                     Spend, recent runs, record counts.
  feeds                      Check every configured feed and report.
  demo                       Seed two weeks of specimen data for the dashboard.
  export --from D --to D     Compile briefings between dates into one file.
      [--out FILE]           Default: doomstadt-export.md in the current directory.
  help                       This.
`;

function flag(args, name) {
  return args.includes(name);
}

function opt(args, name, fallback = null) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function say(line) {
  process.stdout.write(line + "\n");
}

async function cmdStatus() {
  const cfg = loadConfig();
  const today = localISODate(cfg.timezone);
  const spent = monthSpendUSD(today);
  const ceiling = cfg.budget?.monthlyUSD ?? 15;
  const briefings = listBriefings();
  const runs = loadRuns().slice(-6).reverse();

  say(`DOOMSTADT status, ${today}.`);
  say(`Spend this month: ${usd(spent)} of ${usd(ceiling)} ceiling. ${spent >= ceiling ? "Runs will be declined until the ceiling is raised." : "The treasury holds."}`);
  say(`Briefings on record: ${briefings.length}.`);
  say(`Models: daily ${cfg.models?.daily}, weekly ${cfg.models?.weekly}, monthly ${cfg.models?.monthly}.`);
  say(`Schedule (via launchd, if installed): daily ${cfg.schedule?.daily}, weekly ${cfg.schedule?.weeklyDay} ${cfg.schedule?.weekly}, monthly day ${cfg.schedule?.monthlyDay} at ${cfg.schedule?.monthly}.`);
  if (runs.length) {
    say("Recent runs:");
    for (const r of runs) {
      const status = r.ok ? "ok" : `FAILED: ${r.error || "unknown"}`;
      say(`  ${r.ts?.slice(0, 16) || r.date} ${r.cadence}${r.dry_run ? " (specimen)" : ""} ${status}${r.costUSD ? ` ${usd(r.costUSD)}` : ""}`);
    }
  } else {
    say("No runs on record yet. The ledger is empty. It will not remain so.");
  }
}

async function cmdFeeds() {
  const cfg = loadConfig();
  ensureDataDirs();
  say("Interrogating the sources.");
  const results = await checkFeeds(cfg);
  for (const r of results) {
    say(`  ${r.ok ? "OK    " : "SILENT"} [${r.stance}] ${r.name}: ${r.detail}`);
  }
  const silent = results.filter((r) => !r.ok);
  say(
    silent.length
      ? `${silent.length} source${silent.length === 1 ? "" : "s"} did not answer. Replace or remove them in doomstadt.config.json; the search guidance still covers their ground.`
      : "Every source answered. Acceptable."
  );
}

function cmdExport(args) {
  const from = opt(args, "--from");
  const to = opt(args, "--to");
  if (!from || !to) {
    say("Export requires --from and --to (YYYY-MM-DD). The record is precise; requests to it must be too.");
    process.exitCode = 2;
    return;
  }
  const out = opt(args, "--out", "doomstadt-export.md");
  const entries = listBriefings()
    .filter((e) => e.date >= from && e.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!entries.length) {
    say(`No briefings on record between ${from} and ${to}.`);
    process.exitCode = 2;
    return;
  }
  const parts = [`# DOOMSTADT compiled record, ${from} to ${to}\n`];
  let missing = 0;
  for (const e of entries) {
    try {
      const md = fs.readFileSync(path.join(BRIEFINGS_DIR, e.file.replace(/\.json$/, ".md")), "utf8");
      parts.push(md);
      parts.push("\n\\newpage\n");
    } catch {
      missing += 1;
    }
  }
  if (missing > 0) say(`${missing} briefing${missing === 1 ? "" : "s"} lacked a markdown record and were skipped. The gap is noted.`);
  fs.writeFileSync(out, parts.join("\n"), "utf8");
  say(`${entries.length} briefings compiled into ${out}. Suitable for study or print.`);
}

export async function main(argv) {
  const [command, ...args] = argv;
  switch (command) {
    case "daily":
    case "weekly":
    case "monthly":
      await safeRunBriefing(command, { dryRun: flag(args, "--dry-run"), force: flag(args, "--force") });
      break;
    case "serve": {
      const { startServer } = await import("./server.js");
      startServer({ port: opt(args, "--port") ? Number(opt(args, "--port")) : undefined });
      break;
    }
    case "demo": {
      const n = seedDemo();
      say(`${n} specimen briefings written, ledger and feedback seeded. Every one of them is labeled as a specimen.`);
      say("View them: doomstadt serve");
      break;
    }
    case "status":
      await cmdStatus();
      break;
    case "feeds":
      await cmdFeeds();
      break;
    case "export":
      cmdExport(args);
      break;
    case "help":
    case undefined:
      say(HELP);
      break;
    default:
      say(`Unknown command: ${command}. Doom does not guess at intentions.\n`);
      say(HELP);
      process.exitCode = 2;
  }
}
