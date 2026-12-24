# VisualFlow — Product Modules

> Product documentation managed as code. Each module represents a user-facing feature set.

## Conventions

- **Module** = a top-level folder representing a major feature area from the user's perspective
- **README.md** in every folder — summarizes the module/feature and lists its contents
- **Feature specs** follow the template in [`_templates/feature-spec.md`](./_templates/feature-spec.md)
- **User stories** follow the template in [`_templates/user-story.md`](./_templates/user-story.md)
- Complex features get their own sub-folder with a `user-stories/` directory
- **Status** is always `ToDo`, `InProgress`, `Done` or `Parked` (see root `AGENTS.md`)
- Feature specs list their **Code** entry points; the root `AGENTS.md` Feature map indexes them all
- Simple features are documented in a single `.md` file

## Module Index

| Module | Description | MVP | Status |
|--------|-------------|-----|--------|
| [story/](./story/) | **The product.** Animation engine: one story of scenes, beats and snapshots on a canvas larger than the frame; web player with auto-play and key-snapshot step mode | Yes | `InProgress` |
| [slide-editor/](./slide-editor/) | Legacy deck authoring (slides, widgets). Parked | No | `Parked` |
| [slide-visuals/](./slide-visuals/) | Legacy deck building blocks — atoms, molecules, widgets, layouts. Parked | No | `Parked` |
| [slide-player/](./slide-player/) | Legacy deck web player. Parked; the story web player replaces it | No | `Parked` |
| [home-page/](./home-page/) | Landing page for new visitors — value proposition, demo showcase, CTA | Yes | `ToDo` |
| [demo/](./demo/) | Interactive product demonstration and sample presentations | Yes | `ToDo` |
| [pricing/](./pricing/) | Plan comparison page with Free, Pro, Team, and Enterprise tiers | Yes | `ToDo` |
| [user-profile/](./user-profile/) | Logged-in user dashboard — projects library, subscription & billing management | Yes | `ToDo` |
| [auth/](./auth/) | Log in and sign up by email code, Google and GitHub as options | Yes | `InProgress` |
| [backoffice-admin/](./backoffice-admin/) | Internal admin panel for customer management and platform operations | No | `ToDo` |

## Templates

| Template | Purpose |
|----------|---------|
| [feature-spec.md](./_templates/feature-spec.md) | Standard structure for documenting a product feature |
| [user-story.md](./_templates/user-story.md) | Standard format for user stories with acceptance criteria |

## Folder Structure Overview

```
product-modules/
├── README.md                  ← you are here
├── _templates/
│   ├── feature-spec.md
│   └── user-story.md
├── slide-editor/              ★ Deck editor, grouped by task cluster (see its README)
│   ├── deck-management/
│   ├── element-editing/
│   ├── animation-and-timing/
│   ├── narration-and-voice/
│   ├── theming/
│   ├── ai-assistant/
│   ├── preview-and-export/
│   └── _reference/            (animations catalog, canvas specs)
├── story/                     ★ Story engine beside the deck (ADR-002)
├── slide-visuals/             ★ Visual building blocks (shared across editor & player)
│   ├── visual-items/
│   │   ├── atoms/
│   │   ├── molecules/
│   │   ├── layout-molecules/
│   │   └── interactive-layouts/
│   ├── content-layouts/
│   │   ├── columns/
│   │   ├── grids/
│   │   ├── cards-slide/
│   │   ├── navigation/
│   │   └── other/
│   └── layouts-and-templates/
├── slide-player/
├── home-page/
├── demo/
├── pricing/
├── user-profile/
├── auth/
└── backoffice-admin/
```

## Related Documentation

- [Product Summary](../product-summary/product-summary.md) — Business context, vision, ICP, and competitive analysis
- [MVP Specification](../product-summary/MVP-Minimum-Viable-Product.md) — MVP scope, timeline, and success metrics
- [Technical Architecture](../technical-architecture/overview.md) — System design, tech stack, and architecture decisions
