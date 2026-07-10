// House-style enforcement: no em dashes anywhere in the repository, in code,
// copy, or documentation. En dashes draw a warning. Run: npm run lint:voice

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const EM = String.fromCharCode(0x2014);
const EN = String.fromCharCode(0x2013);
const SKIP_DIRS = new Set(["node_modules", ".git", "data", ".claude"]);
const SKIP_FILES = new Set(["package-lock.json"]);
const EXTS = new Set([".js", ".mjs", ".json", ".html", ".css", ".md", ".plist", ".sh", ".yml", ""]);

let emCount = 0;
let enCount = 0;

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) scan(path.join(dir, entry.name));
      continue;
    }
    if (SKIP_FILES.has(entry.name) || !EXTS.has(path.extname(entry.name))) continue;
    const file = path.join(dir, entry.name);
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (line.includes(EM)) {
        emCount += 1;
        console.log(`FORBIDDEN em dash  ${rel}:${i + 1}`);
      }
      if (line.includes(EN)) {
        enCount += 1;
        console.log(`warning: en dash   ${rel}:${i + 1}`);
      }
    });
  }
}

scan(ROOT);

if (emCount > 0) {
  console.log(`\n${emCount} em dash${emCount === 1 ? "" : "es"} found. The standard is absolute. Fix them.`);
  process.exit(1);
}
console.log(`Voice lint passed. ${enCount ? `${enCount} en dash warning(s) noted.` : "No forbidden dashes."}`);
