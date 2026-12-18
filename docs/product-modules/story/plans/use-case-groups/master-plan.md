# Use case groups: master plan

Plan folder: `docs/product-modules/story/plans/use-case-groups/` (this file is `master-plan.md`)
Status: done
Auto-merge: all automatically (author, 2026-12-18): each phase PR is squash-merged into `dev` once CI is green, after syncing with `dev`.

## Goal

The key frames page shows several hundred frames from every story we keep, and the author wants to look at the good ones. The player, the pattern gallery and the key frames page each group the stories their own way: eight player sections that grew one demo set at a time, gallery groups by catalogue category, and key frames groups copied from both. This plan:

1. limits the key frames page, by default, to the stories the author marked **best** (`gallery/marks.json`), and makes that file the one record of "best" (the player's star reads it too);
2. regroups every list into six shared sections, by what a story shows and what it was made from.

### The six sections

| # | Section | What goes in |
|---|---|---|
| 1 | **Patterns** | One visual or motion idea each: build up, rearrange, look closer, camera, links and paths, containers |
| 2 | **Combined patterns** | Several patterns in one story: Beyond slides, Warehouse, Quarterly review, Motion verbs in one story, Camera moves, Chapters, Launch review, Two scenes, Topic details |
| 3 | **Maps** | The map verbs and the map use cases (UC-MAP) |
| 4 | **Storyboards from speech** | Drafted from the words alone: the voice stories, and the v2 of the use cases |
| 5 | **Storyboards from scene descriptions** | Drafted from scene descriptions, with or without speech: the v1 of AI Media Library and Departments (briefs written as "Scene 1, Scene 2"); in the gallery also the planning board with scenes |
| 6 | **Static-slide presets** (parked) | Slide-like pictures built from layout presets: the Frame areas stories and the v1 layout stories |

A story version belongs to exactly one section. Section 6 is parked: it comes last, starts closed and says so.

## Scope

- In scope: the best filter on `/review/frames`; the player's star from `marks.json`; one section module read by the player, the pattern gallery and key frames; the map use cases as player demos; docs and the feature map.
- Out of scope: moving gallery folders (scripts and tests use their paths); loading gallery files in the player; marks on moves between frames (KF5); deleting parked stories.

## Execution

- Base: `dev`
- Branch: `feat/use-case-groups`; after a merge, the next phase on `feat/use-case-groups-p<n>` from the updated `dev`, in the same worktree
- Worktree: yes, `../VisualStory-use-case-groups` (another session works in parallel in its own worktree)
- Check: `pnpm check` (lint, typecheck, test); `pnpm --filter @visual-flow/story test` while iterating
- Commits: Conventional Commits, `feat(story): <what> (UG P<n>.<m>)`, body says why, attribution line as the session gives
- Pull requests: title `feat(story): <phase name> (UG P<n>)`, body: summary, changes, test plan; `gh pr create --base dev`
- Merge: as `.claude/skills/ship-to-dev/SKILL.md` steps 4–6: sync with `dev` first, green CI (`gh pr checks --watch`), `gh pr merge --squash --delete-branch`, delete the branch everywhere
- Checkpoints: blocking findings only
- Release: to `main` is a separate request

## Phases

### P1 — Key frames show best stories only

- Status: done
- Phase file: [`P1-best-frames.md`](./P1-best-frames.md)
- Delivery: branch `feat/use-case-groups`, PR "feat(story): key frames show best stories only (UG P1)" into `dev`, one commit per step
- Detail: ready · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P1.1 Best versions from `marks.json`, found where key frames lists them (gallery file or demo); `FrameSource.best`
- P1.2 "Best stories only" switch on the key frames page, on by default; a message when nothing is marked best
- P1.3 The player's star reads `marks.json` through `/api/use-cases/v2`; `BEST_VERSION` removed

### P2 — One section list, and the player regrouped

- Status: done
- Phase file: [`P2-sections-player.md`](./P2-sections-player.md)
- Delivery: branch `feat/use-case-groups-p2`, PR "feat(story): six sections for the player's stories (UG P2)" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Blocking questions: none. Answered (author, 2026-12-18): Frame areas stories go in the parked section 6; section 5 brings back the v1 of AI Media Library and Departments.

Steps:
- P2.1 Docs: the six sections and the rule, in the story README, the use case README and the feature map (with P1's files)
- P2.2 `components/story-sections.ts` (sections, groups, rows with the versions they show); key frames read it (`group` = `<section> / <group>`); tests (each version once, every demo placed, every best key a source)
- P2.3 The map use case scripts as player demos (`components/map-demos.ts`), Maps grouped by the catalogue's sub-categories; tests
- P2.4 The player draws the six sections (`StoryNav.tsx`), section 6 marked parked; `player-sections.ts`, `KEPT_V1`, `hasV1` removed; checked in the browser before the PR

Deviations (lead, 2026-12-18, within the author's decisions): section 5 in the player holds the two v1 only (the planning board's scenes version is a gallery file, P3); key frames switch to the new module in P2, not P3; because each version is listed once, Frame areas groups no longer repeat v2-only stories or Launch review. Detail in the phase file.

### P3 — Gallery and key frames use the same sections

- Status: done
- Phase file: [`P3-sections-gallery-frames.md`](./P3-sections-gallery-frames.md)
- Delivery: branch `feat/use-case-groups-p3`, PR "feat(story): gallery and key frames by section (UG P3)" into `dev`, one commit per step
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none

Steps:
- P3.1 One list of the six sections (`lib/sections.ts`), read by `story-sections.ts` and `StoryNav`
- P3.2 GAL-UC-01 and GAL-UC-02 get their v1 back (fixture version, `about` fixed); the `about` of patterns without a v1 no longer claims one
- P3.3 Every gallery pattern has a section: from its group, or its optional `section` (GAL-BIZ-16: scene descriptions)
- P3.4 The gallery page lists by section, then group
- P3.5 Key frames: the Section family, the same six for every source; Group kept as the second level
- P3.6 Docs: story README, gallery README, pattern gallery plan and tracking, key frame proposal, feature map

Deviations (lead, 2026-12-18): steps split from three to six, same scope; key frames place a gallery file made from layout presets (`.spec.md`, `v3-…` model drafts) in *Static-slide presets*, as the player does with v1 layout and Frame areas stories. Detail in the phase file.

## Open questions

None.

## Progress log

- 2026-12-18 · plan approved; auto-merge all; P2 questions answered; worktree `../VisualStory-use-case-groups` from `dev` 2dbc2c6
- 2026-12-18 · P1 · in progress
- 2026-12-18 · P1 · in review; rebased on dev fe73d09; review round 1: no blocking, nits fixed (P1.fix); round 2: no blocking, two one-line nits fixed
- 2026-12-18 · P1 · done; PR #71 squash-merged into dev (0f2ec4c), CI green
- 2026-12-18 · P2 · in progress on `feat/use-case-groups-p2`
- 2026-12-18 · P2 · in review; review round 1: no blocking, nits fixed (P2.fix); browser check done; plan finding (c01/c02 v1 in the gallery) moved to P3.1
- 2026-12-18 · P2 · done; PR #72 squash-merged into dev (68f5f7f), CI green
- 2026-12-18 · P3 · in progress on `feat/use-case-groups-p3`
- 2026-12-18 · P3 · review round 1: one blocking (docs table) and nits fixed (P3.fix); browser check done; done with its PR (the plan's last), merged after green CI
