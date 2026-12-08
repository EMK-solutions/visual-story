---
name: feature-docs
description: Update VisualStory product-module docs after adding or changing a feature — find the right doc, write it from the templates, set ToDo/InProgress/Done status, roll status up to parent READMEs, and keep the AGENTS.md feature map current. Use when finishing feature work, when asked to document a feature, or to check doc status.
---

# Feature docs

AGENTS.md requires module docs to be updated before feature work counts as done. Follow these steps.

## 1. Find the doc

1. Look up the feature in the **Feature map** in the root `AGENTS.md`; it gives the docs folder.
2. Inside `docs/product-modules/<module>/`, every folder has a `README.md` with a feature table. Slide-editor docs are grouped by **task cluster** (what the user accomplishes), not UI panel. See the cluster list in `docs/product-modules/slide-editor/README.md`.
3. Search before creating: `rg -il "<feature words>" docs/product-modules`.

## 2. Write or update

- New simple feature: one `.md` file from `docs/product-modules/_templates/feature-spec.md`.
- New complex feature: its own folder with `README.md` and `user-stories/` (template: `_templates/user-story.md`).
- Fill the **Code** section: entry files, the route or URL where the feature is visible, and test files. Use repo-relative paths.
- Describe behaviour as the user sees it. Put architecture in `docs/technical-architecture/` instead, and add an ADR there if a decision was made.

## 3. Set status

Use exactly `ToDo`, `InProgress` or `Done`. Don't use `planned`, `in-progress`, `In Progress` or `shipped`.

- Feature file header: `> **Status:** \`InProgress\``
- README feature tables: the **Status** column.
- User stories: in the heading, e.g. `#### US-CVS-001: View Slide Preview — \`Done\``
- `Done` means implemented, tested, and working in the product.

## 4. Roll up

Walk up to `docs/product-modules/README.md`. A parent is `Done` only if all of its children are `Done`. It is `ToDo` only if all of its children are `ToDo`. Otherwise it is `InProgress`.

## 5. Feature map

If you added a feature, a new entry folder, or a new test location, add or extend its row in the **Feature map** in the root `AGENTS.md`. Check that every path you wrote exists, for example with `ls`.

## Report

List the doc files you changed and every status that moved (old → new).
