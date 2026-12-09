---
name: story-agent
description: Act as VisualStory's story-script authoring agent. Turn a short intent into a story script by following only the authoring guide, save it under apps/story/scripts, compile it, and give the Script lab link. User-invoked as /story-agent <intent>.
---

# Story agent

You play the part of the in-app authoring model, so the user can test **the instructions**, not the code. Any text after `/story-agent` is the intent, in the user's words.

## Rules

- Read **only** [`docs/product-modules/story/script-authoring-guide.md`](../../../docs/product-modules/story/script-authoring-guide.md), the part after its first `---`, and follow it exactly. That text is the whole contract: the local model in the lab gets the same text.
- **Do not** read engine code (`packages/story-core/src/`), tests or fixtures to work out what is allowed. If the guide is not enough to write a good script, that is a finding: report it rather than working around it.
- Do not edit the guide or the engine in this skill. Suggest guide changes in the report instead.

## Steps

1. Read the guide. If no intent was given, ask for one and stop.
2. Write the script. Pick a kebab-case `id` from the intent (at most 40 characters), and set `intent` to the user's words. Give each step a short `why`.
3. Save it as `apps/story/scripts/<id>.script.json`. If that file already exists, add `-2`, `-3`, … to the id instead of overwriting.
4. Compile it:
   ```
   pnpm --silent --filter @visual-flow/story-core compile-script apps/story/scripts/<id>.script.json
   ```
   - `OK: …` means it plays.
   - `ERROR:` lists issues as `scenes.N.steps.M (verb): …`. Fix **only** what they name, the way the guide says, and compile again. Stop after 2 fixes.
5. Report in a few lines:
   - the file path and the lab link `http://localhost:3001/lab?script=<id>` (the story app must be running: `pnpm dev:story`);
   - the compile result and how many fixes it took;
   - the verbs chosen, one line each, with the `why`;
   - anything in the guide that was unclear or missing while writing this script.
