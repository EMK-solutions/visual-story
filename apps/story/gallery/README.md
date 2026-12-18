# Pattern gallery

Short example stories, one picture pattern each, in up to four versions with the same words. Plan and status: [master plan](../../../docs/product-modules/story/plans/pattern-gallery/master-plan.md), [tracking](../../../docs/product-modules/story/plans/pattern-gallery/gallery.md). Open with the story app running: `/lab/gallery`.

- `<group>/<pattern>/pattern.json`: id, title, group, phase, use case, the words file, and the versions, and optionally `section`, one of `patterns`, `combined`, `maps`, `from-speech`, `from-scenes`, `static-presets`.
- The page lists the patterns by the player's six sections, then by group. A pattern's section is its `section`, else its group's (`src/lib/gallery-sections.ts`: the single-pattern groups go to Patterns, Cinematic to Combined patterns, Maps to Maps, Business and both use-case groups to Storyboards from speech). GAL-BIZ-16 sets `from-scenes` because it has `words.scenes.md`. A new group needs a line in that file.
- A version is a file in the same folder (`*.spec.md`, `*.script.json` or `*.project.json`) or a `fixture`: the id of a demo story in `apps/story/src/components/demo-stories.ts`.
- `words.narration.md`: the words every version speaks.
- `marks.json`: the author's marks. Changed only through the page.
