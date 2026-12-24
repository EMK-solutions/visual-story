---
name: run-app
description: Start VisualStory's apps and open the right pages to see a change — the deck web app (:3000) or the story preview (:3001), the slide editor with story frames, demos, players, and the Hyperframes video export. Use when asked to run, preview, screenshot, or check a feature in the real app.
---

# Run the app

Prefer the Browser pane's dev-server launcher (`preview_start` with `.claude/launch.json`) over raw shell processes. If `.claude/launch.json` doesn't exist, create it:

```json
{
  "version": "0.0.1",
  "configurations": [
    { "name": "web", "runtimeExecutable": "pnpm", "runtimeArgs": ["dev:web"], "port": 3000 },
    { "name": "story", "runtimeExecutable": "pnpm", "runtimeArgs": ["dev:story"], "port": 3001 }
  ]
}
```

Outside the desktop app, run `pnpm dev:web` or `pnpm dev:story` in the background from the repository root.

## Which app, which page

| To see… | Start | Open |
|---------|-------|------|
| Slide editor, including story frames, Topics, Chapters and Launch review | web | http://localhost:3000/en/slide-editor |
| Previous deck editor | web | http://localhost:3000/en/slide-editor-old |
| Data structures of the Beyond slides demo (project, story, scenes, beats, snapshots, JSON) | web | http://localhost:3000/en/data-structures |
| Video player (Remotion, lazy) | web | http://localhost:3000/en/slide-play-video |
| Widget and layout demos | web | http://localhost:3000/en/demo, `/en/transitions-demo`, `/en/ui-components` |
| Story preview (demo stories from `story-core` fixtures) | story | http://localhost:3001 |

Routes live under `apps/web/src/app/[locale]/(app)/`. Use the locale `en`.

## Checking a change

1. Wait for the first compile; the first request to a route is slow with Next.js dev.
2. Read the page as text first (`get_page_text` / `read_page`). Take a screenshot for visual or animation changes.
3. Check the console for errors (`read_console_messages`, `onlyErrors`).
4. For story motion, the timeline is a pure function of time. Pause and scrub rather than judging a live animation from a single screenshot.

## Story video export

`pnpm --filter @visual-flow/story render` writes `apps/story/hyperframes/output/four-cards.mp4`. It needs Node ≥ 22.19, FFmpeg on PATH, and Chrome; `pnpm exec hyperframes doctor` (in `apps/story`) reports what is missing. See `apps/story/hyperframes/README.md`.

## Environment

Supabase, Stripe, OpenAI and ElevenLabs features need keys in `apps/web/.env.local` (copy from `.env.example`). Without Supabase env vars the auth middleware is skipped. `pnpm supabase:start` runs a local project with an email inbox; how to log in with it: `docs/product-modules/auth/authentication.md`. The story app asks for an account on the dev server only with `STORY_REQUIRE_LOGIN=on`. Only `/dashboard` and `/projects` require a login (`protectedPrefixes` in `apps/web/src/lib/supabase/middleware.ts`). The editor, demo and story pages use local demo data.
