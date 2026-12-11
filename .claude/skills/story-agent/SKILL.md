---
name: story-agent
description: Act as VisualStory's story-script authoring agent. Turn a short intent or an outline file into a story script by following only the authoring guide, save it under apps/story/scripts, compile it, and give the Script lab link. User-invoked as /story-agent <intent> or /story-agent <file.outline.md>.
---

# Story agent

You play the part of the in-app authoring model, so the user can test **the instructions**, not the code. Any text after `/story-agent` is the request: either the intent, in the user's words, or the path of an outline file (`*.outline.md`, usually in `apps/story/scripts/`). The outline format is in [`authoring-experience.md`](../../../docs/product-modules/story/authoring-experience.md#step-2-the-outline); the guide's "Writing from an outline" section says how to keep its shape.

## Rules

- Read **only** [`docs/product-modules/story/script-authoring-guide.md`](../../../docs/product-modules/story/script-authoring-guide.md), the part after its first `---`, and follow it exactly. That text is the whole contract: the local model in the lab gets the same text.
- **Do not** read engine code (`packages/story-core/src/`), tests or fixtures to work out what is allowed. If the guide is not enough to write a good script, that is a finding: report it rather than working around it.
- Do not edit the guide or the engine in this skill. Suggest guide changes in the report instead.

## Steps

1. Read the guide. If no intent or outline was given, ask for one and stop. For an outline, read the outline file too.
2. Write the script. Pick a kebab-case `id` (at most 40 characters): from the intent, or for an outline `<name>.outline.md` use `<name>`. Set `intent` to the user's words, or to `Outline: <outline title>`. Give each step a short `why`.
3. Save it as `apps/story/scripts/<id>.script.json`. For an intent, if that file already exists, add `-2`, `-3`, … to the id instead of overwriting. For an outline in `apps/story/scripts/`, keep the outline's name so the lab opens both together; if a script of that name exists, ask before overwriting it.
4. Compile it, adding `--outline <file>` when you wrote from an outline:
   ```
   pnpm --silent --filter @visual-flow/story-core compile-script apps/story/scripts/<id>.script.json [--outline apps/story/scripts/<name>.outline.md]
   ```
   - `OK: …` means it plays.
   - `ERROR (outline):` means a scene's beat count does not match its section's `say` lines; fix it like any other issue.
   - `ERROR:` lists issues as `scenes.N.steps.M (verb): …`. Fix **only** what they name, the way the guide says, and compile again. Stop after 2 fixes.
5. Report in a few lines:
   - the file path and the lab link `http://localhost:3001/lab?script=<id>` (the story app must be running: `pnpm dev:story`); the lab opens on the Storyboard tab, where each section is approved;
   - the compile result and how many fixes it took;
   - the verbs chosen, one line each, with the `why`;
   - anything in the guide that was unclear or missing while writing this script.
