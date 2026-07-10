# Sources

## The collection model

Doomstadt collects in two layers:

1. RSS and Atom feeds, polled at most a few times per day with conditional
   requests. These provide candidate items and, critically, links to primary
   pages the model can then read directly with the web fetch tool.
2. Web search through the Anthropic API's server-side search tool, capped per
   run, spent on verification and on reaching the priority sources that do
   not publish usable feeds (ASIO, DFAT, ODNI, PJCIS pages and similar).

Feeds first, search second. This is cheaper, and it is better discipline:
searches verify, they do not wander.

## Reading both sides

A source list made only of friendly official channels tells you what one side
says about itself. Doomstadt therefore carries stance labels on every source
and deliberately includes adversary-official and adversary-state-media
channels (foreign ministry statements, TASS, Global Times) alongside
allied-official, wire, and think-tank sources.

The point is not balance theatre. Knowing what is claimed is a different and
necessary thing from knowing what is true. The tradecraft rules (see
TRADECRAFT.md) require adversary claims to be attributed as claims and graded
accordingly, never laundered as fact. The same attribution rule applies to
allied officials, because the discipline only works if it is symmetric.

Court filings get their own stance: they are one of the few adversarial
document types where claims are made under procedural rules and tested, which
usually earns them better credibility grades than press statements.

## The configured feeds

The list in `doomstadt.config.json` is a starting set, weighted toward
Australia and the Indo-Pacific per the reader's focus. Some agencies do not
publish reliable feeds; they are covered by the search guidance instead.
Feeds break over time. Run `doomstadt feeds` to interrogate every source;
dead ones are reported, never fatal to a run.

## Terms of use and rate limits

A recurring automated job owes sources more care than a one-off manual visit:

- Feed polling uses conditional GET (ETag and Last-Modified), a 15 second
  timeout, an identifying user agent, and runs at most a few times per day.
  RSS exists to be polled; this is well within polite use.
- Page reads and searches go through Anthropic's server-side web fetch and
  web search tools rather than direct scraping from this machine, and both
  are capped per run in the config.
- Doomstadt never bulk-downloads, never crawls, and stores only its own
  written analysis plus titles, links, and short quotes consistent with fair
  dealing for research and study.
- If you add feeds, check the publisher's terms. Wire services in particular
  (Reuters, AP) do not offer public feeds; that is why they appear in search
  guidance rather than the feed list.

## Changing the mix

Everything lives in `doomstadt.config.json`:

- `feeds.sources`: add or remove feeds, each with a stance and weight.
- `searchGuidance.prioritySources`: domains the model should prefer per
  stance when it searches. Guidance, not a hard filter, so genuinely new
  sources are never invisible.
- `focus`: the standing collection requirements, in plain language.
