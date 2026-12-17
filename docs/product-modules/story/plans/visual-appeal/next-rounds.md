# Visual appeal: next rounds (proposal)

> **Status:** `ToDo`. Decided on 2026-12-15: *Motion style* yes; the gallery comes first, before the small fixes ([gallery plan](../pattern-gallery/master-plan.md)). Whether a model may write free scenes is tested in the gallery ([authoring levels](./authoring-levels.md)). Follows [Phase 1](../../test-plans/visual-appeal-phase1.md). Replaces Phases 2 to 4 of the first plan.

## What round 1 taught us

- **The author's eye is the only judge we trust so far.** My score sum ranked the three warehouse versions wrong.
- **Full, plain pictures beat motion in empty frames.** Sol's draft, with big cards that fill the frame, was preferred over a version with more motion and small things.
- **The gold version shows where the top is.** Today no spec or script can produce it.
- **Not every story should move that much.** How much is a choice of the author.

## Motion style

One setting per story: **how much the pictures move and change.** It is passed to the model, which reads the guide part for that style, and to the engine, which sets its defaults from it.

| Style | Looks like | Pictures | Camera | Good for |
|---|---|---|---|---|
| **Calm** | Clean slides with good builds, a little beyond PowerPoint | Mostly replaced; items build up one by one; one thing leads | Hardly ever | Presenting live, step by step; reviews, status, board meetings |
| **Guided** | A picture grows out of the last one | What stays moves to its new place; numbers change in place; cards open into their parts | Into a detail and back, at key moments | Explaining a process, a plan, a change |
| **Cinematic** | The gold warehouse: one world the camera travels through | Amounts as units, things that turn into others, routes | A journey | Videos, launches, one strong argument |

**Why a style, and not one way that fits all:**
- **The scorecard:** a calm story is not worse because its camera stays still. So the style decides which lines of the scorecard count, and what "enough" means.
- **The engine:** the style sets the defaults the author never sees, such as move times, holds, and whether what stays is carried over or cleared.

**Proposals for the details:**

1. **The model proposes, the author decides.** The draft request returns a proposed style with one reason, for example "Guided: the script walks through one order step by step". The author can change it before the pictures are made.
2. **Calm is the safe default.** It is closest to what business users know, and it fails most gently.
3. **A scene may differ.** A calm story can have one guided scene for its main point. This is the same choice, made per scene, and comes later.
4. **Names:** *Motion style* for the setting; *Calm*, *Guided*, *Cinematic* for its values. Alternatives: *Animation style*, *Story style*; *Classic / Flowing / Cinematic*.

## Round 2: a gallery of patterns, judged by the author

**Goal:** facts about what looks good, one picture pattern at a time, instead of one score per story.

**1. Choose the patterns.** About 12, each a common thing a business script says. Examples:
- one big number;
- two numbers compared;
- a number that changes;
- three to five steps;
- a loop;
- a whole and its parts;
- before and after;
- a list of points;
- a timeline;
- a place on a map;
- one thing among many (spotlight);
- amounts as units.

**2. Make two or three variants of each,** with the same words: Sol's way, a hand-made spec, and for some a hand-made project like the gold version.

**3. One page in the lab shows them all,** a contact sheet per pattern. Each picture can be played, and has the buttons **good**, **fix** and **bad** and a field for a note. The marks are saved as JSON beside the test runs, so later rounds and judges can read them.

**4. The author's marks decide** which variant becomes the example for the guide. Every *fix* goes into the [to-fix list](./to-fix.md).

| | |
|---|---|
| **Claude Code work** | about 1.5 to 2.5 h; the gallery page is the larger part |
| **Author's time** | about 20 to 30 min for 12 patterns |
| **Paid model calls** | none, if Sol's variants are taken from saved runs; a few cents if some must be drafted |

## Round 3: two judge models

**Goal:** a judge that agrees with the author, so that later rounds can run without the author watching every picture.

1. **Two vision models from other families than the drafting model** (for example Google and Anthropic, since Sol is OpenAI). Each compares two contact sheets of the same pattern or story, with pictures from the middle of the moves too. It is asked twice, in both orders, because [judges tend to favour the first shown and their own family](https://www.heygen.com/research/introducing-code2video-benchmark). Its reasons follow the lines of the scorecard.
2. **Calibration:** the judges see the pairs the author marked in round 2, without the marks. A judge is used only if it agrees with the author on at least 12 of 15 pairs. If the two disagree, the pair goes to the author.
3. **It can't judge rhythm** from stills. Pace stays with the author and with `variety`.

**Cost:** about $1 to $3 per round of 15 pairs × 2 orders × 2 judges, at today's list prices for vision input; to be checked when it is planned.

## Then: phases that run on their own, with the author at each gate

Each phase changes one thing: the guide for one style, one item of the to-fix list, or one new verb. Then it runs the same:

1. **Draft:** Sol drafts the round's scripts again.
2. **Count:** `variety` and the fault counts.
3. **Judge:** each new draft against the last accepted one.
4. **Author's gate:** the author sees the pairs where the judges disagreed, plus a few random ones. The phase is kept only on their yes.

At first the author looks at every pair. The share of pairs shown to the author goes down as long as the judges keep agreeing with them.

## Order (decided 2026-12-15)

1. **Round 2, the gallery,** phases G0 and G1 ([plan](../pattern-gallery/master-plan.md)). It may change what needs a small fix and what needs rebuilding.
2. **The fixes** from the to-fix list, sorted again by the G1 marks.
3. **Motion style:** the setting, *Calm* as the default, and the guide for *Calm* first.
4. **Round 3,** the judges, calibrated on the gallery's marks.
5. **Guided style:** the guide part, and a number that changes and a card that opens in the spec (M3, M4).
6. **Cinematic:** units, things that turn into others, routes (M6). The largest piece; only once the others work.
