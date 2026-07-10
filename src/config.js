import fs from "node:fs";
import path from "node:path";
import { ROOT, readJSON } from "./util.js";

const CONFIG_PATH = path.join(ROOT, "doomstadt.config.json");

export function loadConfig() {
  const cfg = readJSON(CONFIG_PATH);
  if (!cfg) {
    throw new Error(
      "doomstadt.config.json is missing or malformed. The configuration is the foundation. Restore it from the repository."
    );
  }
  return cfg;
}

// Reads ANTHROPIC_API_KEY from the environment, falling back to a local .env
// file. No third-party dotenv dependency: the format here is strictly KEY=value.
export function loadApiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  try {
    const env = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
    for (const line of env.split("\n")) {
      const m = line.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/);
      if (m && m[1]) return m[1].replace(/^["']|["']$/g, "");
    }
  } catch {
    // No .env file. The caller decides how to fail.
  }
  return null;
}

export function modelFor(cfg, cadence) {
  return cfg.models?.[cadence] || "claude-sonnet-5";
}

export function searchBudgetFor(cfg, cadence) {
  const s = cfg.search || {};
  if (cadence === "daily") return s.maxSearchesDaily ?? 8;
  if (cadence === "weekly") return s.maxSearchesWeekly ?? 5;
  return s.maxSearchesMonthly ?? 6;
}
