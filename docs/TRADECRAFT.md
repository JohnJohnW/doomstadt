# Tradecraft

This document is the analytical standard Doomstadt holds itself to. The engine
enforces it twice on every run: once in the collection prompt, and once in a
separate challenge pass that reviews the draft before anything is recorded.
Verified, then verified again.

## Fact and assessment are different things

A fact is a sourced claim about the world. An assessment is a judgment the
analyst makes on top of facts. Every briefing item keeps them physically
separate: a facts block with sourcing, then an assessment block that must cite
its basis. A sentence that blends the two without marking which is which fails
the challenge pass.

## Estimative language (ICD 203)

Likelihood judgments use the words of estimative probability from the US
Intelligence Community's analytic standard ICD 203. One band per judgment,
no synonyms, no "possibly":

| Band | Range |
|---|---|
| almost no chance | 1 to 5 percent |
| very unlikely | 5 to 20 percent |
| unlikely | 20 to 45 percent |
| roughly even chance | 45 to 55 percent |
| likely | 55 to 80 percent |
| very likely | 80 to 95 percent |
| almost certain | 95 to 99 percent |

Where a judgment is not a likelihood claim (a diagnostic judgment about the
present, for instance), the band is recorded as not applicable and the
assessment states what it rests on instead.

## Confidence is not probability

Confidence (low, moderate, high) describes the quality, depth, and
corroboration of the evidence base. It is stated separately from the
probability band, because they answer different questions. "Likely, low
confidence" is an honest and common judgment: the evidence points one way,
and there is not much of it. Collapsing the two is how overconfident analysis
happens, and it is the single most common failure of ordinary news.

## Source grading (Admiralty system)

Each fact carries a two-part grade from the NATO Admiralty system:

- Reliability of the source: A (completely reliable) to F (cannot be judged)
- Credibility of the information: 1 (confirmed by independent sources) to 6 (cannot be judged)

So "B2" means a usually reliable source whose specific claim is probably true.
Two subtleties the grades encode:

1. An official statement is A1 or A2 evidence THAT the statement was made.
   The truth of what it asserts is a separate question and may grade far lower.
2. A wire report citing one anonymous official is roughly B3 regardless of
   how prestigious the outlet is.

## Stance discipline

Every source carries a stance label: allied-official, wire, think-tank,
adversary-official, adversary-state-media, academic, court-filing, ngo, other.
The rule is symmetric: what any government says about itself is a claim.
Adversary statements are collected deliberately, because knowing what is
claimed is necessary and different from knowing what is true. They are always
attributed ("the ministry states...") and never laundered into narrative voice.
The same attribution discipline applies to allied officials.

## Corroboration and selection

- Single-source claims are labeled single-source in the fact's checked field.
- An item that is both single-source and minor does not run. The cut is noted.
- Three well-sourced items beat fifteen thin ones. There is no quota. A
  briefing with zero items and a silence note is a valid, honest product.

## What was checked

Every fact records what was actually done: primary statement read, second
source compared, transcript consulted, claim only. The reader should never
have to take a conclusion on faith when the trail can be shown.

## Continuity

The ledger (entities, threads, themes) and prior briefings are injected into
every run. An unchanged story is not re-reported. An item that continues a
thread must say what changed. Weekly briefings synthesize the week's dailies
instead of re-searching them; monthlies audit the month and are required to
produce hindsight: what earlier briefings got wrong, missed, or that only
became clear later. Error is data.

## The challenge pass

Every draft is reviewed by a second model pass with different instructions:
verify the bands, confidence levels, and grades exist and are used correctly,
strip sensational vocabulary, downgrade or cut unsupported items, and enforce
attribution. The pass is adversarial by design. Its loyalty is to the
standard, not to the draft.

## Reader feedback without silent suppression

Verdicts (important, signal, noise) shape future emphasis for sixty days and
then decay. Two safeguards keep this honest: the prompt forbids suppressing
genuinely new developments because similar past items were marked noise, and
any run whose selection was shaped by feedback must say so in a visible
preference note. Nothing is ever hidden silently.

## Style

- No em dashes, no en dashes, anywhere. Enforced three times: in the prompt,
  by a sanitizer on generated output, and by `npm run lint:voice` on the repo.
- No tabloid vocabulary. Intensity comes from precision.
- Uncertainty is stated plainly. "We do not know" is a complete sentence.
