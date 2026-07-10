# Doomstadt

Doomstadt is a personal, local-first intelligence digest. It produces daily, weekly, and monthly briefings by reading primary sources, separating sourced fact from analytic judgment, and carrying memory of prior coverage forward so each run builds on the last instead of starting cold.

It is a personal study tool built for one reader. It is not an official product, is not affiliated with any government, media organisation, or intelligence agency, and does not claim the authority of one. Every page it renders states this plainly.

## Contents

1. Problem statement
2. Architecture decision
3. System architecture
4. Analytical framework
5. Run pipeline
6. Data model
7. Installation
8. Command reference
9. Configuration
10. Cost model
11. Scheduling
12. Data and privacy
13. Repository layout
14. License

## 1. Problem statement

General news coverage has three recurring failures for a reader trying to track an evolving situation over time.

First, it rarely separates a sourced fact from the outlet's own interpretation of that fact. A single sentence often does both at once.

Second, it expresses uncertainty in vague qualifiers ("could," "may," "some believe") rather than a calibrated scale, so two claims with very different evidentiary weight read as equally confident.

Third, it treats each article as a standalone event rather than the continuation of something the reader has already been following, so daily coverage never accumulates into an understanding of a longer arc.

Doomstadt addresses each of these directly: a two pass generation pipeline that separates collection from adversarial review, a probability and confidence framework borrowed from intelligence tradecraft rather than invented ad hoc, and a persistent ledger of entities and threads that is read back into every subsequent run.

## 2. Architecture decision

Three architectures were considered for where this system runs and how it is triggered.

### Option A: Claude.ai artifact

An artifact running inside claude.ai can call the underlying model with no visible credential, because the hosting environment supplies it. Setup cost is zero.

This option was rejected as the primary architecture. An artifact only executes when a person opens it and interacts with it. A tool whose premise is an unattended daily briefing cannot be built on a substrate that requires the reader to remember to run it. It also has no capacity to reach a scheduler, no durable file system for a growing ledger, and no server side web search tool available to it in that execution context.

### Option B: Cloud hosted service

A always on cloud deployment (a small virtual machine or a managed function on a cron trigger) guarantees the briefing exists at a fixed time regardless of whether any particular device is powered on.

This option was rejected as the default. It introduces a recurring hosting bill on top of the API cost, a deployment surface to patch and maintain, and a second location, outside the operator's own machine, where a personal intelligence record would be stored. For a single reader with a personal, cost sensitive use case, that overhead is not justified by the marginal gain over the option below.

### Option C: Local first CLI with OS level scheduling

The system runs entirely as a Node.js command line program on the operator's own machine. Scheduling is delegated to the operating system's native job scheduler (launchd on macOS). All state is stored in plain JSON and Markdown files on local disk.

This is the architecture that was built. The trade being made explicitly: `launchd`'s `StartCalendarInterval` mechanism does not guarantee execution at the wall clock instant configured. If the machine is asleep at the scheduled time, the job runs at the next wake, not at the missed time. For a single user reading a personal daily briefing over breakfast, a briefing produced shortly after the laptop wakes is an acceptable substitute for one produced at exactly six o'clock while the laptop was closed. Hosting cost is zero. API cost is the only recurring cost, and it is metered and capped, described in section 10.

### Migration path

The command line program itself is scheduler agnostic. Section 11 documents an optional GitHub Actions workflow that triggers the same commands from a cloud runner on a fixed cron schedule, for a reader who later decides the local scheduling trade is no longer acceptable. That workflow commits its output back into the repository it runs from, and is documented as unsuitable for a public repository for that reason.

```mermaid
flowchart LR
    subgraph Rejected["Considered and rejected"]
        A["Claude.ai artifact\nZero setup, no scheduling capability"]
        B["Always on cloud service\nGuaranteed schedule, ongoing hosting cost"]
    end
    subgraph Chosen["Chosen architecture"]
        C["Local first CLI\nOS scheduler, zero hosting cost"]
    end
    subgraph Migration["Optional later migration"]
        D["GitHub Actions on a private repository\nCloud schedule, same code, no hosting bill"]
    end
    A -. rejected: no unattended trigger .-> C
    B -. rejected: unjustified overhead .-> C
    C == documented migration path ==> D
```

## 3. System architecture

The program has four layers: a scheduling trigger external to the process, a run pipeline that performs collection and analysis, a flat file data store, and a dashboard server that reads the same store for human consumption. No layer depends on a database server or a network service beyond the Anthropic API and the configured feed and search sources.

```mermaid
flowchart TB
    subgraph Trigger["Scheduling trigger"]
        LA["launchd agent\n(daily, weekly, monthly)"]
        GA["GitHub Actions workflow\n(optional, private repository only)"]
    end

    subgraph Pipeline["Run pipeline (src/run.js)"]
        CFG["Configuration loader\n(src/config.js)"]
        FEED["Feed collector\n(src/feeds.js)"]
        PROMPT["Prompt builder\n(src/prompts.js)"]
        API["Anthropic API client\n(src/anthropic.js)"]
        LEDGER["Ledger merge\n(src/ledger.js)"]
        RENDER["Markdown renderer\n(src/render.js)"]
    end

    subgraph Store["Local data store (data/)"]
        BRIEF["briefings/*.json and *.md"]
        LSTORE["ledger.json"]
        RUNS["runs.jsonl"]
        FEEDBACK["feedback.json"]
        CACHE["cache/feeds.json"]
    end

    subgraph Serve["Dashboard (src/server.js)"]
        HTTP["HTTP server, bound to 127.0.0.1"]
        WEB["Static client (web/)"]
    end

    LA --> CFG
    GA --> CFG
    CFG --> FEED
    FEED --> CACHE
    FEED --> PROMPT
    PROMPT --> API
    API --> RENDER
    API --> LEDGER
    RENDER --> BRIEF
    LEDGER --> LSTORE
    CFG --> RUNS

    HTTP --> BRIEF
    HTTP --> LSTORE
    HTTP --> RUNS
    HTTP --> FEEDBACK
    WEB --> HTTP
```

Every module in the pipeline is a plain ES module with a single responsibility, listed in section 13.

## 4. Analytical framework

Two established tradecraft standards govern how every briefing item is structured. Both are enforced in the JSON schema the model is constrained to produce, not left to the model's discretion. The full standard is documented in `docs/TRADECRAFT.md`.

### Words of estimative probability

Likelihood judgments are expressed using the seven bands defined in Intelligence Community Directive 203, the current United States intelligence community standard for analytic tradecraft.

| Band | Approximate range |
|---|---|
| Almost no chance | 1 to 5 percent |
| Very unlikely | 5 to 20 percent |
| Unlikely | 20 to 45 percent |
| Roughly even chance | 45 to 55 percent |
| Likely | 55 to 80 percent |
| Very likely | 80 to 95 percent |
| Almost certain | 95 to 99 percent |

Confidence (low, moderate, or high) is recorded separately from the probability band. Confidence describes the depth and quality of the evidence base; probability describes the estimated likelihood of the outcome. The two are independent judgments and the schema requires both.

### Source grading

Every factual claim carries a two character grade from the NATO Admiralty system: a letter from A to F rating the reliability of the source, and a digit from 1 to 6 rating the credibility of that specific piece of information. A claim graded B2 comes from a usually reliable source and is probably true; a claim graded A1 from an official statement is certain only as evidence that the statement was made, not as evidence that its content is accurate.

Every source additionally carries a stance label (allied official, wire service, think tank, adversary official, adversary state media, academic, court filing, non-governmental organisation, or other). Claims from official channels of any government, allied or adversary, are recorded as attributed claims, never restated as fact in narrative voice.

```mermaid
flowchart LR
    subgraph Item["A single briefing item"]
        FACT["Facts\n(claim, source, stance, Admiralty grade, what was checked)"]
        ASSESS["Assessment\n(judgment, probability band, confidence level, basis)"]
    end
    FACT -- "basis for" --> ASSESS
```

## 5. Run pipeline

A briefing is produced by two sequential calls to the model, with distinct instructions and distinct constraints.

The first call, the collection pass, is given the reader's configured focus areas, the ledger of open threads and tracked entities, recent prior coverage, recent reader feedback, and a set of candidate items pulled from configured feeds. It is granted the server side web search and web fetch tools, within a configured per run search budget, and produces an unstructured draft.

The second call, the challenge pass, receives that draft and is instructed to review it adversarially against the tradecraft checklist in section 4: verify every probability band and confidence level is present and justified, verify every fact carries a source grade, strip any claim that cannot show its sourcing, and enforce the house style. It has no tool access and is constrained to return output conforming exactly to a JSON schema, so the result is guaranteed to be structurally valid.

```mermaid
sequenceDiagram
    participant Trigger as Scheduler
    participant Pipeline as Run pipeline
    participant Feeds as Configured feeds
    participant Model as Anthropic API
    participant Store as Local data store

    Trigger->>Pipeline: Invoke cadence (daily, weekly, or monthly)
    Pipeline->>Store: Load ledger, prior coverage, recent feedback
    Pipeline->>Feeds: Poll configured RSS and Atom feeds
    Feeds-->>Pipeline: Candidate items
    Pipeline->>Model: Collection pass (web search and web fetch tools enabled)
    Model-->>Pipeline: Draft briefing, unstructured text
    Pipeline->>Model: Challenge pass (structured output, no tools)
    Model-->>Pipeline: Validated briefing conforming to schema
    Pipeline->>Store: Persist briefing (JSON and Markdown), merge ledger updates, append usage record
```

Weekly runs synthesize the week's stored daily briefings rather than re-searching the same ground, and are required to produce a hindsight note identifying anything earlier coverage got wrong or missed. Monthly runs perform the same synthesis over the stored weekly and daily record and additionally audit the ledger for threads that should be closed or marked dormant.

## 6. Data model

The persistent ledger tracks three kinds of record across every run: entities, themes, and threads. A thread moves through a defined set of states as coverage of it continues or lapses.

```mermaid
stateDiagram-v2
    [*] --> New
    New --> Developing: Follow-up coverage recorded
    Developing --> Developing: Continued activity
    Developing --> Resolved: Outcome confirmed
    Developing --> Dormant: No activity for an extended period
    Dormant --> Developing: Activity resumes
    Resolved --> [*]
    Dormant --> [*]: Retired on monthly review
```

Ledger updates proposed by the model are merged into the stored ledger by deterministic code in `src/ledger.js`, not written directly by the model. This keeps the historical record (first seen date, appearance count, status transitions) under program control rather than subject to regeneration on every run.

## 7. Installation

Requires Node.js 20 or later and an Anthropic API key.

```
npm install
cp .env.example .env
```

Set `ANTHROPIC_API_KEY` in `.env`. The key is read from the environment or from this file and is never written to any log, generated briefing, or run record.

To explore the system without an API key or any cost, seed two weeks of clearly labelled specimen data:

```
node bin/doomstadt demo
node bin/doomstadt serve
```

The dashboard is then available at `http://127.0.0.1:4676`, bound to localhost only.

## 8. Command reference

| Command | Description |
|---|---|
| `doomstadt daily` | Produce the daily briefing. |
| `doomstadt weekly` | Produce the weekly briefing, synthesized from the stored daily record. |
| `doomstadt monthly` | Produce the monthly strategic review, synthesized from the stored weekly and daily record. |
| `doomstadt daily` (with `--dry-run`) | Produce a specimen briefing with no API call and no cost. |
| `doomstadt daily` (with `--force`) | Override the monthly budget ceiling for a single run. |
| `doomstadt serve` | Start the dashboard server. Accepts `--port`. |
| `doomstadt status` | Report month to date spend, recent run outcomes, and record counts. |
| `doomstadt feeds` | Poll every configured feed and report which answered. |
| `doomstadt demo` | Seed specimen data for exploring the dashboard without cost. |
| `doomstadt export` | Compile briefings between two dates into a single file for study, print, or archival. Accepts `--from`, `--to`, and `--out`. |

## 9. Configuration

All configuration lives in `doomstadt.config.json` at the repository root:

| Key | Purpose |
|---|---|
| `masthead` | Title, tagline, and handling caveat displayed on every page. |
| `focus` | The standing collection requirements, in plain language. |
| `timezone` | IANA timezone used for date calculations and the scheduler. |
| `models` | Model identifier used for each cadence. |
| `search` | Per run search and fetch budgets, and the tool version identifiers in use. |
| `budget` | Monthly spend ceiling in United States dollars. |
| `feedback` | Number of days a reader verdict continues to influence run emphasis. |
| `feeds` | The list of RSS and Atom sources polled before each daily run, each with a stance label and a weight. |
| `searchGuidance` | Priority source domains by stance, used to steer the model's own search strategy. This is guidance, not a filter; a genuinely new source is never excluded from consideration. |
| `schedule` | The times used to generate the launchd configuration in section 11. |
| `server` | The port the dashboard binds to. |

## 10. Cost model

Each run performs exactly two model calls (the collection pass and the challenge pass described in section 5). The dominant cost driver is the server side web search tool, billed at ten United States dollars per one thousand searches, independent of and in addition to ordinary token cost.

| Run | Model | Search budget | Estimated monthly cost |
|---|---|---|---|
| Daily | claude-sonnet-5 | Up to 8 searches | Approximately 8 to 12 United States dollars |
| Weekly | claude-sonnet-5 | Up to 5 searches | Approximately 1.5 United States dollars |
| Monthly | claude-opus-4-8 | Up to 6 searches | Under 1 United States dollar |

The realistic total at default configuration is approximately 10 to 14 United States dollars per month. The default budget ceiling in `doomstadt.config.json` is 15 United States dollars.

Three mechanisms enforce this ceiling in practice:

First, every cost estimate in this system is computed to err high: it prices cache write tokens at their full premium rate and ignores any introductory or promotional pricing the underlying model may currently carry.

Second, every run appends its actual measured usage (input tokens, output tokens, cache tokens, search count) and its estimated dollar cost to `data/runs.jsonl`, a plain append only log. Both `doomstadt status` and the dashboard's status page read this log to display month to date spend against the configured ceiling.

Third, once month to date estimated spend reaches the configured ceiling, further runs are declined with an explicit message rather than executed silently. A single run can be forced past a reached ceiling with the `--force` flag; the ceiling itself can be raised in configuration.

Full detail, including how to reduce cost by adjusting the model or search budget per cadence, is in `docs/COSTS.md`.

## 11. Scheduling

### launchd (macOS, primary mechanism)

```
bash ops/install-launchd.sh
```

This installs three launchd agents under `~/Library/LaunchAgents`, reading the times configured in `doomstadt.config.json`. Standard output and standard error for each cadence are written to `data/logs/`. To remove the agents:

```
bash ops/uninstall-launchd.sh
```

### GitHub Actions (optional, cloud scheduled)

`ops/github-actions-daily.yml.example` documents an alternative that triggers on a fixed cron schedule from a GitHub hosted runner rather than the operator's own machine, removing the dependency on the machine being awake at the scheduled time. This workflow commits its output (the briefing files, the ledger, and the run log) back into the repository it runs in. Its header comment states explicitly that it must only be enabled on a private repository, since running it against a public repository would publish the operator's personal intelligence record and API usage record publicly. It is not enabled by default and requires deliberate setup, including adding an API key as a repository secret and removing the `data/` exclusion from `.gitignore` on the private repository where it runs.

## 12. Data and privacy

Every file this system produces or reads is stored under `data/` at the repository root: rendered briefings in both JSON and Markdown form, the entity and thread ledger, the reader feedback record, the run and spend log, and a feed response cache. This directory is excluded from version control by `.gitignore` and exists only on the machine it runs on.

The dashboard server binds exclusively to `127.0.0.1` and does not accept connections from any other network interface.

The API key is read from the environment or from a local `.env` file, itself excluded from version control, and is never written to a log, a generated briefing, or the run record.

Calls to the Anthropic API for briefing generation are subject to Anthropic's own data handling terms, as with any use of that API, independent of this system's local storage guarantees.

## 13. Repository layout

```
bin/doomstadt              Command line entry point
src/
  cli.js                   Command dispatch and argument parsing
  config.js                Configuration and API key loading
  run.js                   Run pipeline orchestration and budget guard
  anthropic.js              Anthropic API client, both model passes, error mapping
  prompts.js                System instructions, prompt construction, JSON schema
  feeds.js                  RSS and Atom polling with conditional requests
  ledger.js                 Deterministic ledger merge and digest for prompts
  store.js                  Briefing, feedback, and run log persistence
  render.js                 Markdown rendering of a structured briefing
  demo.js                    Specimen data generation
  server.js                  Dashboard HTTP server and study view renderer
  util.js                    Shared helpers, including house style enforcement
web/
  index.html, app.js, style.css, favicon.svg   Dashboard client
docs/
  TRADECRAFT.md              The full analytical standard
  SOURCES.md                 Source selection rationale and terms of use posture
  COSTS.md                   The complete cost model
ops/
  install-launchd.sh, uninstall-launchd.sh      launchd scheduling
  github-actions-daily.yml.example              Optional cloud scheduling
scripts/
  lint-voice.mjs             House style enforcement across the repository
  make-favicon.mjs           Favicon generation from source geometry
doomstadt.config.json        All runtime configuration
```

## 14. License

MIT. See the license terms for full detail. The name references a fictional sovereign state and carries no affiliation with its rights holder.
