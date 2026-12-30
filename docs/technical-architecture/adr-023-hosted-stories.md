# ADR-023: Stories in the database, and the hosted site

**Status:** Accepted
**Date:** 2026-12-25

## Context

The storyboard studio kept each story as files on the developer's computer, without an owner. A hosted server has no lasting disk, runs as several copies at once, and serves people who must not see each other's stories. The product gets the public name **Animastory** and the domain `animastory.app`. *VisualStory* stays as the name inside the code.

## Decision

1. **Two addresses, two Vercel projects.** `animastory.app` is a small static page (`apps/site`, project `animastory-site`). `app.animastory.app` is the story app (`apps/story`, project `animastory-app`). The parked deck (`apps/web`) is not hosted.
2. **A story belongs to a workspace.** Tables: `stories` (the document of a story), `story_versions` (answer, project and prompt of a version), `story_voices`, `story_recording_words` and `story_voice_runs`. Row rules use the workspace rules of [ADR-020](./adr-020-shared-accounts.md): a guest reads, a member changes. The app reads and writes with the session of the person, never with the secret key, so the row rules always hold.
3. **The document stays one JSON value** in the form the files had. The column is `json`, not `jsonb`, because `jsonb` changes the order of keys, and requests to a model must stay the same.
4. **A change names the revision it started from.** Several servers can work on one story, so a queue inside one process is not enough. A save with an old revision is refused, and the change starts again from the new document, at most 5 times.
5. **Sound is in the private bucket `story-sounds`**, under the id of the workspace. Vercel takes at most 4.5 MB in a request, so the browser sends a recording straight to the bucket with a signed address. The server then checks it and makes it part of the voice. The original sound or video file is not kept on the hosted site.
6. **Files stay in development.** `storyStore()` and `voiceStore()` choose: the database when an account is needed, files otherwise. A dev server without the log-in works as before.
7. **Work after the answer** (a generated voice) runs with `after()`. Its state is in the database, with a sign of life every 3 seconds. A run without one for 30 seconds counts as stopped.
8. **The lab and the review pages are for development only.** They work with files of the repository. A hosted site answers 404 for `/lab` and `/review`, and the left panel leaves them out.
9. The functions and the database are in Frankfurt.

## Alternatives

- **One project with the home page inside the app.** Then each change of the home page releases the app, and the session cookie of the app is sent to marketing pages.
- **The app at `animastory.app/app`.** It needs a rewrite between two projects, and the app a base path in all its links and API calls.
- **A table for each part of a story** (scenes, notes, looks). The document is always read and written as a whole, and its form still changes. Tables per part would need a migration for each change.
- **Vercel Blob for sound.** The rules of the workspace would have to be written a second time.

## Consequences

- A request can take at most 300 seconds on the Vercel Hobby plan. Of 46 earlier model runs, 3 took longer (at most 386 seconds). Such a run is cut off on the hosted site.
- A story that was made as files is not moved to the database.
- `supabase/config.toml` holds the hosted settings of the sign-in under `[remotes.production]`. The emails go out through Resend. Its key and the secret key of the bot check are given in the terminal, not in the file.
