# VisualStory — Claude Code Configuration

@AGENTS.md

## Deep context (read on demand, not every session)

| When you work on… | Read |
|-------------------|------|
| Architecture, stack, data model, flows | `docs/technical-architecture/overview.md` |
| Deck scenes, widget state layers, step navigation | `docs/technical-architecture/adr-001-scenes-widget-state-layers.md` |
| Story engine, snapshots, beats, export | `docs/technical-architecture/adr-002-story-engine.md`, then `docs/product-modules/story/` |
| Product vision, ICP, priorities | `docs/product-summary/product-summary.md` |
| MVP scope | `docs/product-summary/MVP-Minimum-Viable-Product.md` (pre-pivot; tech details historical) |

## Claude-specific

- Skills in `.claude/skills/`: `feature-docs` (update module docs + status), `run-app` (start web/story and open the right URLs), `ship-to-dev` (user-invoked only: branch → commits → PR into dev → CI → squash-merge → delete branch → sync dev).
- Use `/compact` at logical breakpoints and `/clear` between unrelated tasks.
- Keep subagent tasks focused; for "where is X" questions, check the Feature map in AGENTS.md before searching.
