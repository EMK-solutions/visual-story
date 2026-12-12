# KL6: Full test round and tuning

Master plan: [master-plan.md](./master-plan.md) · Status: in progress

## Context

All layouts are merged (KL5, 88e48fd). This phase measures all briefs with the final guide, fixes what is ordinary and cheap, and leaves a replay set. Open points of the earlier phases: "Open, for KL6" in [P3-via.md](./P3-via.md) and [P4-tier1.md](./P4-tier1.md).

## Steps

### [ ] KL6.1 Run the briefs

| Run | Set | Calls |
|---|---|---|
| 18 KL2, 10 KL3, 12 KL4 drafts | `kl6-kl2`, `kl6-kl3`, `kl6-kl4` | 40 |
| kl4-10 twice more | `kl6-10b`, `kl6-10c` | 2 |
| Notes of KL2 (6), KL3 (3), KL4 (4) | same sets | 13 |
| **Total** | | **55**, at most 15 more after fixes |

The 18 KL5 and 12 KS6 drafts of 2026-12-12 (`kl5-r2`, `kl5-r2-ks6`) and the KL5 notes are reused: since then only draft repairs that don't change them were added.

### [ ] KL6.2 Judge and report

- Sonnet, with the checklist of the earlier rounds; `tests/kl6-report.md`: first-try validity, matches, notes applied, seconds and tokens, compared with the report of each phase.

### [ ] KL6.3 Tune

- Guide, draft hints and small code fixes, picked by how often the case occurs in ordinary briefs and notes. Rare points go to the roadmap (KL7).
- A replay set: the specs of this round as fixtures with the expected layouts, so that a change of the engine shows without a model call.
- Tests: `pnpm check`; stored sets measure the same apart from what the step names.

### [ ] KL7.1 Roadmap entries

In the same pull request.

## Deviations from the master plan

1. The KL5 and KS6 drafts are not run again, see KL6.1 (lead, auto-accept).

## Review
