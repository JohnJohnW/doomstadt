# Costs

Doomstadt is honest about what it costs before you run it, meters what it
actually spent afterward, and declines to run once a monthly ceiling is
reached. No surprises is a feature.

## What you pay for

- Hosting: nothing. The tool runs on your machine; the dashboard binds to
  localhost. The optional GitHub Actions variant also costs nothing at this
  usage level on the free tier.
- Anthropic API: tokens plus web search. Search is $10 per 1,000 searches
  ($0.01 each). Web fetch has no per-call fee; fetched pages are billed as
  ordinary input tokens.
- Per-MTok token prices used in the estimates below (standard rates as of
  July 2026; Sonnet 5 has cheaper introductory pricing through August 2026,
  so real bills should come in under these):

| Model | Input | Output |
|---|---|---|
| claude-sonnet-5 | $3 | $15 |
| claude-opus-4-8 | $5 | $25 |
| claude-haiku-4-5 | $1 | $5 |

## Estimated monthly bill at the default configuration

Each run makes two model calls (collection with search, then the challenge
pass) and the estimates below assume the full search budget is spent, which
it often is not.

| Run | Model | Searches | Est. per run | Est. per month |
|---|---|---|---|---|
| Daily | Sonnet 5 | up to 8 | ~$0.25 to $0.40 | ~$8 to $12 |
| Weekly | Sonnet 5 | up to 5 | ~$0.25 to $0.40 | ~$1.50 |
| Monthly | Opus 4.8 | up to 6 | ~$0.60 to $0.90 | ~$0.80 |

Realistic total: roughly $10 to $14 per month at standard pricing, less
during the Sonnet 5 introductory period. The default budget ceiling is $15.

To spend less:

- Set `models.daily` to `claude-haiku-4-5` (roughly halves daily token cost;
  analysis quality drops, and the engine automatically falls back to the
  basic search tool variant on Haiku).
- Lower `search.maxSearchesDaily`. Searches and the pages they pull in are
  most of the bill.
- Trim the feed list. Fewer candidates means smaller prompts.

To spend more where it counts, the monthly review already runs on Opus 4.8:
one run a month at the strongest model costs less than a dollar and is where
deep synthesis pays off.

## The three cost controls

1. Estimates that err high. The cost model uses standard pricing and prices
   cache writes at their premium, so the guard trips early rather than late.
2. A metered record. Every run appends actual token and search usage plus an
   estimated dollar figure to `data/runs.jsonl`. `doomstadt status` and the
   dashboard's Status view show month-to-date spend against the ceiling.
3. A hard ceiling. When month-to-date spend reaches `budget.monthlyUSD`, runs
   are declined with a plain statement, not failed. Override a single run
   with `--force`, or raise the ceiling deliberately.

The dollar figures Doomstadt reports are estimates computed from usage counts
and the price table above. Your Anthropic console is the authoritative bill;
check it the first week you run this and adjust the ceiling to taste.

## Where the data lives

Everything Doomstadt knows sits in `data/` inside this repository folder:
briefings as JSON and Markdown, the ledger, feedback, the run log, and a feed
cache. It is git-ignored by default, private to this machine, readable
without any tool, and yours to delete at any time. Nothing is stored anywhere
else, with one exception you control: the optional GitHub Actions variant
commits `data/` to a private repository, and its warning header says so.
API calls to Anthropic are subject to Anthropic's data handling terms, the
same as any use of the API.
