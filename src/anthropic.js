import Anthropic from "@anthropic-ai/sdk";

// Standard per-MTok pricing, used for the budget guard. Deliberately ignores
// the Sonnet 5 introductory discount so estimates err high, never low.
const PRICES = {
  "claude-sonnet-5": { input: 3, output: 15 },
  "claude-opus-4-8": { input: 5, output: 25 },
  "claude-opus-4-7": { input: 5, output: 25 },
  "claude-opus-4-6": { input: 5, output: 25 },
  "claude-sonnet-4-6": { input: 3, output: 15 },
  "claude-haiku-4-5": { input: 1, output: 5 },
};
const SEARCH_PRICE_USD = 0.01; // $10 per 1,000 searches

const MAX_OUTPUT_TOKENS = 16000;
const MAX_CONTINUATIONS = 6;

export function makeClient(apiKey) {
  return new Anthropic({ apiKey });
}

function priceFor(model) {
  const key = Object.keys(PRICES).find((k) => model.startsWith(k));
  return PRICES[key] || PRICES["claude-opus-4-8"];
}

export function estimateCostUSD(model, usage) {
  const p = priceFor(model);
  const inputTok = (usage.input_tokens || 0) + 1.25 * (usage.cache_creation_input_tokens || 0) + 0.1 * (usage.cache_read_input_tokens || 0);
  return (
    (inputTok * p.input) / 1_000_000 +
    ((usage.output_tokens || 0) * p.output) / 1_000_000 +
    (usage.searches || 0) * SEARCH_PRICE_USD
  );
}

export function emptyUsage() {
  return { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, searches: 0 };
}

export function addUsage(total, u) {
  total.input_tokens += u?.input_tokens || 0;
  total.output_tokens += u?.output_tokens || 0;
  total.cache_read_input_tokens += u?.cache_read_input_tokens || 0;
  total.cache_creation_input_tokens += u?.cache_creation_input_tokens || 0;
  total.searches += u?.server_tool_use?.web_search_requests || 0;
  return total;
}

// The dynamic-filtering tool variants need Opus 4.6+, Sonnet 4.6+, or Fable.
// Anything else falls back to the basic variants.
function toolVersions(cfg, model) {
  const modern =
    /^claude-(opus-4-[678]|sonnet-5|sonnet-4-6|fable-5|mythos-5)/.test(model);
  if (modern) {
    return {
      search: cfg.search?.webSearchToolType || "web_search_20260209",
      fetch: cfg.search?.webFetchToolType || "web_fetch_20260209",
    };
  }
  return { search: "web_search_20250305", fetch: "web_fetch_20250910" };
}

function thinkingFor(model) {
  // Sonnet 5 runs adaptive thinking when the field is omitted. Opus 4.6+
  // needs it set explicitly. Older models are left alone.
  if (/^claude-opus-4-[678]/.test(model)) return { type: "adaptive" };
  return undefined;
}

function textOf(message) {
  return message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

// Pass 1: collection. Server-side web search and web fetch are enabled; the
// model reads sources and drafts the briefing as text. Handles pause_turn
// continuations and accumulates usage across them.
export async function runCollectPass(client, { cfg, model, system, prompt, maxSearches }) {
  const tools = [];
  const versions = toolVersions(cfg, model);
  tools.push({ type: versions.search, name: "web_search", max_uses: maxSearches });
  tools.push({ type: versions.fetch, name: "web_fetch", max_uses: cfg.search?.maxFetches ?? 12 });

  const usage = emptyUsage();
  let messages = [{ role: "user", content: prompt }];
  let message;

  for (let i = 0; i <= MAX_CONTINUATIONS; i++) {
    const params = {
      model,
      max_tokens: MAX_OUTPUT_TOKENS,
      system,
      tools,
      messages,
    };
    const thinking = thinkingFor(model);
    if (thinking) params.thinking = thinking;

    message = await client.messages.stream(params).finalMessage();
    addUsage(usage, message.usage);

    if (message.stop_reason !== "pause_turn") break;
    // The server paused a long tool-use turn. Resend the assistant content
    // unchanged and it resumes where it left off.
    messages = [...messages, { role: "assistant", content: message.content }];
  }

  if (message.stop_reason === "refusal") {
    throw new ApiFailure("The model declined the request on policy grounds. Nothing was recorded.");
  }
  if (message.stop_reason === "max_tokens") {
    // The draft was cut off. Pass 2 will still structure what exists, but the
    // truncation is surfaced so the operator knows the standard slipped.
    return { text: textOf(message), usage, truncated: true };
  }
  return { text: textOf(message), usage, truncated: false };
}

// Pass 2: challenge and structure. No tools. The response is constrained to
// the briefing schema, so the output is guaranteed to parse.
export async function runStructurePass(client, { model, system, prompt, schema }) {
  const usage = emptyUsage();
  const params = {
    model,
    max_tokens: MAX_OUTPUT_TOKENS,
    system,
    messages: [{ role: "user", content: prompt }],
    output_config: { format: { type: "json_schema", schema } },
  };
  const thinking = thinkingFor(model);
  if (thinking) params.thinking = thinking;

  const message = await client.messages.stream(params).finalMessage();
  addUsage(usage, message.usage);

  if (message.stop_reason === "refusal") {
    throw new ApiFailure("The model declined the structuring pass on policy grounds. Nothing was recorded.");
  }
  if (message.stop_reason === "max_tokens") {
    throw new ApiFailure("The structured briefing exceeded the output ceiling and was truncated. The run is void; nothing partial was recorded.");
  }

  const text = textOf(message);
  try {
    return { briefing: JSON.parse(text), usage };
  } catch {
    throw new ApiFailure("The structuring pass returned output that does not parse. The run is void; nothing partial was recorded.");
  }
}

export class ApiFailure extends Error {}

// Maps SDK errors to plain-language failure states. The report failed to meet
// the standard; the app does not apologise, it states what happened.
export function describeApiError(err) {
  if (err instanceof ApiFailure) return err.message;
  if (err instanceof Anthropic.AuthenticationError) {
    return "The API rejected the key. Check ANTHROPIC_API_KEY in .env. No key, no collection.";
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return "The API key lacks permission for this model or feature. Verify the key's workspace settings.";
  }
  if (err instanceof Anthropic.NotFoundError) {
    return "The API does not recognise the configured model. Check the models section of doomstadt.config.json.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "The API rate limit was reached. The run was declined upstream. It will succeed later; nothing needs fixing here.";
  }
  if (err instanceof Anthropic.BadRequestError) {
    return `The API refused the request as malformed: ${err.message}`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "The network did not answer. The run was abandoned intact; run it again when the connection returns.";
  }
  if (err instanceof Anthropic.APIError) {
    return `The API returned an error (${err.status ?? "unknown status"}): ${err.message}`;
  }
  return `Unexpected failure: ${err?.message || String(err)}`;
}
