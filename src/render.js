// Renders a structured briefing to Markdown: the file that lands on disk and
// the shape used for study export. Field-report register, numbered paragraphs.

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function briefingToMarkdown(cfg, { date, cadence, briefing, meta }) {
  const m = cfg.masthead || {};
  const lines = [];
  const title = `${m.title || "DOOMSTADT"} ${cadence.toUpperCase()} BRIEF`;

  lines.push(`# ${title}`);
  lines.push("");
  lines.push(`${m.caveat || "PERSONAL INTELLIGENCE DIGEST"} // ${date}`);
  if (m.tagline) lines.push(`*${m.tagline}*`);
  lines.push("");
  lines.push("## Bottom line");
  lines.push("");
  lines.push(briefing.headline_assessment);
  lines.push("");

  let para = 1;
  (briefing.items || []).forEach((item, idx) => {
    lines.push(`## ${idx + 1}. ${item.headline}`);
    lines.push("");
    lines.push(
      `\`${item.region}\` importance ${item.importance}/5` +
        (item.themes?.length ? ` | themes: ${item.themes.join(", ")}` : "") +
        (item.thread ? ` | thread: ${item.thread.slug} (${item.thread.status})` : "")
    );
    lines.push("");
    for (const p of item.body || []) {
      lines.push(`${para}. ${p}`);
      lines.push("");
      para += 1;
    }
    if (item.facts?.length) {
      lines.push("**Facts and sourcing**");
      lines.push("");
      for (const f of item.facts) {
        const src = f.source_url ? `[${f.source_name}](${f.source_url})` : f.source_name;
        lines.push(`- ${f.claim} (${src}; ${f.stance}; grade ${f.grade}; ${f.checked})`);
      }
      lines.push("");
    }
    const a = item.assessment;
    if (a) {
      const band = a.probability === "not applicable" ? "" : ` **${a.probability.toUpperCase()}**,`;
      lines.push(`**Assessment:**${band} ${a.confidence} confidence. ${a.judgment}`);
      lines.push("");
      lines.push(`Basis: ${a.basis}`);
      lines.push("");
      if (a.assumptions?.length) {
        lines.push(`Assumptions: ${a.assumptions.join(" ")}`);
        lines.push("");
      }
      if (a.indicators?.length) {
        lines.push("Indicators to watch:");
        for (const ind of a.indicators) lines.push(`- ${ind}`);
        lines.push("");
      }
    }
    if (item.unknowns?.length) {
      lines.push("What is not known:");
      for (const u of item.unknowns) lines.push(`- ${u}`);
      lines.push("");
    }
    if (item.thread?.update) {
      lines.push(`Thread update: ${item.thread.update}`);
      lines.push("");
    }
    if (item.prior_coverage) {
      lines.push(`Prior coverage: ${item.prior_coverage}`);
      lines.push("");
    }
  });

  if (!briefing.items?.length) {
    lines.push("## No items");
    lines.push("");
    lines.push("Nothing met the standard this period. Silence after checking is a finding.");
    lines.push("");
  }

  if (briefing.watchlist?.length) {
    lines.push("## Watchlist");
    lines.push("");
    for (const w of briefing.watchlist) {
      lines.push(`- **${w.thread}**: ${w.note}${w.expected_next ? ` Next expected: ${w.expected_next}` : ""}`);
    }
    lines.push("");
  }

  if (briefing.hindsight?.length) {
    lines.push("## Hindsight");
    lines.push("");
    for (const h of briefing.hindsight) lines.push(`- ${h}`);
    lines.push("");
  }

  if (briefing.silence_note) {
    lines.push("## Checked, nothing to report");
    lines.push("");
    lines.push(briefing.silence_note);
    lines.push("");
  }

  if (briefing.preference_note) {
    lines.push("## Reader preference adjustments");
    lines.push("");
    lines.push(briefing.preference_note);
    lines.push("");
  }

  lines.push("---");
  if (meta) {
    lines.push(
      `${cap(cadence)} run. Model ${meta.model}. ${meta.usage.searches} searches, ` +
        `${meta.usage.input_tokens + meta.usage.cache_read_input_tokens + meta.usage.cache_creation_input_tokens} input tokens, ` +
        `${meta.usage.output_tokens} output tokens. Estimated cost $${meta.costUSD.toFixed(3)}.` +
        (meta.demo ? " Specimen data, produced for demonstration, not analysis." : "")
    );
  }
  lines.push("");
  return lines.join("\n");
}
