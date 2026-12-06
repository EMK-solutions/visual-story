# Four-card Hyperframes export

Seekable composition for `fourCardsStory()`. On each seek the page calls `stateAt` and sets `translate` / `scale` / `opacity` from the resting card box. Motion curves live in that sample. There is no playback clock on this page.

Duration is 15.5 seconds. Frame size is 1920×1080.

## Render locally

From the repository root:

```bash
pnpm --filter @visual-flow/story render
```

That builds `seek.js`, then runs the Hyperframes CLI (no Lambda, no Remotion). Output:

`apps/story/hyperframes/output/four-cards.mp4`

Equivalent steps:

```bash
pnpm --filter @visual-flow/story build:export
cd apps/story
pnpm exec hyperframes render ./hyperframes -o ./hyperframes/output/four-cards.mp4 --fps 30 --quality draft
```

Requirements: Node.js >= 22.19, FFmpeg on PATH, and Chrome. `pnpm exec hyperframes doctor` reports what is missing. `pnpm exec hyperframes browser` can install the bundled browser. This render does not use Hyperframes Lambda.
