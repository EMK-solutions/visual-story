# Voice-driven stories (VS): master plan

Plan folder: `docs/product-modules/story/plans/voice-sync/` (this file is `master-plan.md`)
Status: in progress
Auto-merge: all automatically (each PR squash-merged into `dev` when CI is green; user answer 2026-12-13). The ⏸ gates still stop

## Context

Story timing is a guess today: each line lasts as long as its words take at 150 words per minute (`packages/story-core/src/speech.ts`), and there is no sound. This plan lets a user record one voice track per story in the Script lab, sends it to a cloud transcription service, and uses the time of each spoken word to drive the story. The goal is to find out how well animation follows a real voice: the words on screen, the pictures, and single elements within a sentence.

**Where this leads.** The product will support three main scenarios. This plan builds the part they share: *a voice with a time for every word drives the story*.

| # | Scenario | Voice comes from | What it adds later |
|---|---|---|---|
| **S1** | **Bring your video**, typically a talking head. The product animates around it: beside the video, video in a corner, other modes | Sound extracted from the video | Video upload, video as an element in the story, story from the transcript |
| **S2** | **Bring your audio** with its script; like S1 without a video, or using only the video's voice | Uploaded file | Audio upload, story from the transcript |
| **S3** | **Bring your text: the main focus.** The product animates a text script, possibly with AI help. The voice is generated while the content is tuned. At the end the user keeps it, or records the same script: the scenes stay, the timing follows the new voice | Text to speech, then optionally the user's recording | Text to speech |

This plan delivers the second half of S3, *record the same script, keep the scenes*. Order after it: a few more use cases if the tests show a need, then text to speech (completes S3), then S2 and S1.

## Scope

- **In scope:** use cases UC-VOICE-001 to 003; one recording per story, up to 5 minutes, one speaker, English, reading the story's lines; recorder in the Script lab; word timings; matching words to lines; captions; acceptance criteria and data sets; the three scenarios in the roadmap.
- **Out of scope, recorded in the roadmap:** text to speech (next), uploading audio or video, a story from a transcript, speakers who leave the script, text typed at speaking pace, key-word flash.
- **Out of scope:** live transcription, re-recording a single line, a manual timing editor, other languages, cloud storage and accounts, the parked deck, video export.

## Use cases

New category `VOICE` in the use-case catalogue, in the format the maps plan introduced.

| ID | Case | What the audience sees | Phase |
|---|---|---|---|
| **UC-VOICE-001** | Pictures follow the voice | Each picture starts to move as the speaker starts its line. A pause holds the picture. Another voice on the same story changes only the timing | VS2 |
| **UC-VOICE-002** | Captions follow the voice | The spoken sentence below the picture, with the current word highlighted | VS2 |
| **UC-VOICE-003** | Items appear as they are named | "The work covers checkout, refunds and fraud": three cards, each arriving on its own word, in one sentence | VS3 |

The accepted criteria are in [acceptance/voice.md](../../use-cases/acceptance/voice.md). *auto*: a test reads it from the engine. *eye*: you judge it in the player.

**Data sets** are transcripts, not sound: a table `word, start, end, line` in `packages/story-core/src/fixtures/data-sets/`, where `line` is the expected match (`null` = said, but not in the story). The same file is the test input and the correct answer, so tests need neither a key nor a microphone.

| Data set | Story | Awkward part |
|---|---|---|
| `voice-clean-read` | *Local AI Media Library* (text in [P0](./P0-use-cases.md#spoken-texts)), read as written | "Analyze" is written, "Analyse" is transcribed |
| `voice-pauses` | Same story, slower | 2 s of silence at the start, a 4 s pause in the middle, one "um", one repeated word |
| `voice-quick-list` | *Payments first* (text in [P0](./P0-use-cases.md#spoken-texts)) | Names 0.4 s apart; "refund" said for the card *Refunds*; one card never named |

The existing demo `c03-onboarding-steps` was the first idea, but it has only four short lines (10 s), too little to judge sync. *Local AI Media Library*, written by the product manager, replaces it with about 45 s. The sets start with timings written by hand. In the test rounds you record the same texts, and real transcripts are added.

## Transcription service

**Recommendation: Google `gemini-transcribe-1`** through the Gemini API. It needs a Gemini API key in `apps/story/.env.local`. That file has only an OpenAI key today, but the app already supports `GEMINI_API_KEY` and has the `@google/genai` library.

| Service | Time of each word | Assessment (official docs, read 2026-12-13) |
|---|---|---|
| **Google `gemini-transcribe-1`** | Yes | **Chosen.** Plain API key, accepts WAV. About $0.0032 per minute |
| OpenAI `whisper-1` | Yes | Works with your key, but **shuts down on 26 February 2027**. Used once as a comparison, not built in |
| OpenAI `gpt-transcribe` | Not documented | OpenAI's successor, $0.0045 per minute. Without word times it can't drive animation |
| ElevenLabs `scribe_v3` | Yes | **Fallback** if Google's timings aren't good enough. About $0.20 per hour; new key needed. Also a candidate for text to speech, the next step |

Privacy: on Gemini's free tier Google may use the content to improve its products; on the paid tier it does not. The GitHub repository is **public**, so recordings are git-ignored and never committed.

## Design decisions (recorded in ADR-005)

| Topic | Decision | Serves |
|---|---|---|
| Story format | New optional `Project.voice`: start time per **beat**, length, words with times, cues per element. Optional, so no schema version change and existing stories play as before. Per beat, not per speech segment, because a segment or a transition can be used by several beats | all |
| **Any voice source** | `Project.voice` is built from *words with times* and does not depend on where they come from. A generated voice or an uploaded file plugs in at the same place. Voice is a layer on the story: adding, replacing or removing it never touches snapshots, scenes or lines | S1, S2, S3 |
| Timeline | `resolveTimeline` (`timeline.ts`) reads `voice` when present: a beat runs from its start to the next beat's start, less a 0.2 s lead; the move keeps its length and the hold takes the rest; a move longer than its beat is shortened. Outline, player and captions all read the timeline, so they follow | all |
| Matching | Our own word matcher in `story-core`: pure code, no model call. Aligns spoken words to the story's lines in order, ignoring case, punctuation, "um" and small word differences. An unmatched line gets a time between its neighbours and is reported. Larger departures from the script are not tuned for in this plan | S3 |
| Beats without words | A beat with an empty line (a silent camera move back, for example) has nothing to match. It plays in the gap before the next spoken line, and takes its time from the end of the beat before it when there is no gap | all |
| Items inside a sentence | No new kind of motion. The move into the picture is stretched over the sentence, and each entering element gets its own window around its word, using the existing `TransitionSegment.timing`. Only when the camera stands still; otherwise the picture moves as in UC-VOICE-001 | all |
| Sound | Recorded in the browser and saved as 16 kHz mono WAV (about 2 MB per minute). Chrome's own recording format has no length and seeks badly | S3 |
| Clock | With a voice, the media element is the clock and the picture follows it, so they can't drift. The hook takes any HTML media element, so a video can be the clock later. Without a voice, `usePlayhead` works as today | S1 |
| Files | Next to the script in `apps/story/scripts/`: `<name>.voice.wav` and `<name>.voice.json` (transcript, plus a fingerprint of the story's lines to spot a changed story). Both git-ignored | S3 |
| Service boundary | `apps/story/src/lib/server/transcribe/`: one interface, one adapter. It takes sound and a file type, not "a recording", so an uploaded file can use it. The key stays on the server; the route is dev-only like the other lab routes (`devOnly()`) | S1, S2 |

Nothing is built ahead for S1 and S2: these are choices about where the boundaries sit, not extra features.

## Execution

- Base: `dev`
- Branch: `feat/story-voice` (VS0); later `feat/story-voice-p<n>` from the updated `dev`, same worktree
- Worktree: yes, `C:\EMK-Dev\VisualStory-voice` (`git worktree add -b feat/story-voice ../VisualStory-voice origin/dev`, then `pnpm install`; you copy `.env.local` there)
- Check: `pnpm check`
- Commits: `feat(story): <what> (VS<n>.<m>)`, body says why, session attribution lines
- Pull requests: one per phase into `dev`, title `feat(story): <phase> (VS<n>)`, procedure as in `.claude/skills/ship-to-dev/SKILL.md` steps 3–6
- Merge: squash when CI is green, as the auto-merge answer says; never into `main`
- Checkpoints: blocking findings, blocking questions, and the product manager gates marked ⏸
- Release: `dev` → `main` is a separate request
- Docs per phase: feature doc `docs/product-modules/story/voice.md`, roadmap, Feature map in `AGENTS.md`

**Since 2026-12-13:** the product manager asked to continue through the whole plan without their approval, and tests at the end. Gates (⏸) and previews no longer stop the work: the recommended option is taken, and what needs the product manager's eyes or voice is collected for one test round after VS3 (the round of VS2.7 moves there). *Eye* criteria stay unanswered, and cases stay below `Supported`, until that round. A permanent deletion, a new paid service or a new package still needs a yes.

## Phases

### VS0 — Scenarios, use cases, data sets

- Status: done
- Phase file: [P0-use-cases.md](./P0-use-cases.md)
- Delivery: branch `feat/story-voice`, PR "docs(story): voice scenarios, use cases and data sets (VS0)", one commit per step
- Detail: ready · Review: opus (data-set tests and checker change) · Implementer: sonnet
- Blocking questions: none (the criteria and data-set format is in `dev` since PR 36, merged 2026-12-13)

Steps:
- VS0.1 Plan files, ADR-005 and its decision-log row, `voice.md`
- VS0.2 Roadmap: the three main scenarios with S3 as the main focus; M6 split into voice sync (`VS0`–`VS3`), text to speech (next), bring your audio, bring your video; the ideas left out of this plan listed as later. `authoring-experience.md`: delivery modes D2, D3 and D3.1 linked to the scenarios
- VS0.3 `use-cases/voice.md` and the catalogue row: 001 to 003 in full, `Proposed`
- VS0.4 ⏸ You confirm the cases and the spoken texts → `Confirmed`
- VS0.5 `acceptance/voice.md`; data sets `voice-clean-read`, `voice-pauses`, `voice-quick-list`; `VOICE` in `STRICT_CATEGORIES`; test: word times rise and never overlap
- VS0.6 ⏸ You accept cases and criteria → `Defined`; regenerate the index

### VS1 — Record and transcribe

- Status: done
- Phase file: [P1-record-and-transcribe.md](./P1-record-and-transcribe.md)
- Delivery: branch `feat/story-voice-p1`, PR "feat(story): record a story and transcribe it (VS1)", one commit per step
- Detail: needed · Review: opus · Implementer: sonnet
- Blocking questions: none (the Gemini key was added by the product manager on 2026-12-13)

Steps:
- VS1.1 Trial before building: one 60 s recording sent to `gemini-transcribe-1` and, as a comparison, `whisper-1`. You supply the recording; 20 words are marked by hand. **Pass: word starts off by at most 0.1 s in the middle case and 0.25 s at worst.** Result and price in ADR-005. If it fails, switch to ElevenLabs and ask for a key
- VS1.2 (a, b) Recordings git-ignored; transcript types and the WAV format; `lib/server/transcribe/` (`types.ts`, `google.ts`): words with times, word ends corrected from the sound; errors in plain words (no key, too long, no speech). Tests with a stored response, no real calls
- VS1.3 `/api/voice` (save, read, delete the recording) and `POST /api/transcribe` (dev-only, Zod, WAV, at most 5 minutes); `voice` files in `scripts-store.ts`
- VS1.4 (a, b) Recorder in the lab, `components/lab/VoicePanel.tsx` with `use-recorder.ts` and `wav.ts`: the story's lines to read from, record, stop, listen, discard, transcribe; message when the microphone is blocked. **Preview before the commit**
- VS1.5 Transcript shown under the recorder; a click on a word plays from there

### VS2 — Pictures and captions follow the voice

- Status: done
- Phase file: [P2-follow-the-voice.md](./P2-follow-the-voice.md)
- Delivery: branch `feat/story-voice-p2`, PR "feat(story): pictures and captions follow the voice (VS2)", one commit per step
- Detail: needed · Review: opus · Implementer: opus (timeline and matching)
- Use cases: 001, 002
- Blocking questions: none. The two additions to the criteria (AC-VOICE-002-2 and AC-VOICE-001-15) were agreed by the product manager on 2026-12-13

Steps, in build order (the demo comes before the screens):
- VS2.1 (a, b) Words made comparable; matcher `packages/story-core/src/voice/align.ts`: spoken words to lines, with weak and missing lines
- VS2.2 (a, b, c) `Project.voice` and `resolveTimeline`; step mode with a voice (a step rests at the end of its line); from a transcript to `Project.voice`
- VS2.3a Captions in the engine: `captionAt(project, t)`
- VS2.6 (a, b, c) Lines that draw one after another; the demo script and a test per *auto* criterion; demos `uc-voice-001` and `-002` in the player (silent)
- VS2.3b Captions in the player
- VS2.4 (a, b) The sound as the clock; the viewer with sound, the switch *Estimated / My voice* and a switch to turn the sound off
- VS2.5a The lab plays the story with the recording ⏸ **Preview with sound: captions, player and the user's own voice**
- VS2.5b Notices for a changed story and for lines not heard, *Match again*. **Preview before the commit**
- VS2.7 ⏸ **Your test round:** you record the story twice, at normal and slow pace, and judge the *eye* criteria. Report in the plan's `tests/` folder; real transcripts (words only) added as data sets if you agree; cases → `Supported`. Your verdict decides whether VS3 goes ahead as planned

### VS3 — Items follow words inside a sentence

- Status: built and merged; the test round (VS3.4) and the findings (VS3.5) are open
- Phase file: [P3-words-drive-elements.md](./P3-words-drive-elements.md)
- Delivery: branch `feat/story-voice-p3`, PR "feat(story): items appear as they are named (VS3)", one commit per step
- Detail: needed · Review: opus · Implementer: opus
- Use cases: 003
- Blocking questions:
  1. When do items wait for their word? With the rule in VS3.1 every new item waits. That suits the photo and video icons in line 1 of *Local AI Media Library*, which are named one after the other. But the face icon of line 4 would wait about 2 s for "recognize", against UC-VOICE-001. Options: A only when one line names two or more new items of the same kind, otherwise everything arrives with the line; B always, as VS3.1 says now; C the author marks such lines. Recommended: A, with a new criterion that checks it on `voice-clean-read`. **Taken: A** (2026-12-13, the product manager tests at the end). The answer changes VS3.1, VS3.2 and the row in ADR-005. New input, 2026-12-13: the product manager later wants to say which parts of the animation play during which words (example in the [roadmap](../../roadmap.md#voice-later)). So VS3 should leave room for C: cues set by the author win over those found by matching.

Steps (in build order; the detail and the deviations are in the phase file):
- VS3.1a Cues in the format, and which items count as new in a move
- VS3.2 The move stretched over the line, one window per waiting item; lines between elements draw after both ends are there
- VS3.1b `voice/item-names.ts` and `voice/cues.ts`: words name items, and `matchVoice` gives cues
- VS3.3a Demo story `uc-voice-003`, one test per *auto* criterion, the new criterion AC-VOICE-003-11
- VS3.3b The demo in the player, the agent's checks in the browser with invented sound. Then review and merge
- VS3.4 ⏸ One test round of the product manager for VS2 and VS3, about 10 minutes
- VS3.5 Findings: what worked, which further use cases are needed, what text to speech can reuse. This is the input for the next plan

## Verification

Each phase is done when:
1. `pnpm check` passes, including a test for each *auto* criterion of its cases.
2. The flow is tried in the lab (`pnpm dev:story`, `http://localhost:3001/lab`): record → transcribe → play, pause, seek, step. An agent can't speak into the microphone, so the recordings are yours at VS1.1, VS2.7 and VS3.4; everything else is checked with data sets.
3. Stories without a recording play exactly as before (existing timeline tests unchanged).

## Risks

| Risk | Handling |
|---|---|
| Word times are not precise enough | Tested first, in VS1.1, with a pass mark and a named fallback |
| Fast speakers: moves are cut short and look rushed | Moves are shortened, never skipped; judged in VS2.7 before VS3 builds on it |
| A wrong match moves a picture at the wrong moment | Lines are matched in order only, and weak matches are shown. A manual fix is left for later |
| The maps plan (MP1 and later) runs in parallel and changes the same files | Small conflicts possible in `roadmap.md`, the catalogue index, `types.ts` and `validate.ts`; each phase starts from the updated `dev` |
| A voice recording ends up in the public repository | `.gitignore` in VS1.3, before the recorder exists; the trial file stays outside the repository |

## Open questions

None that block the whole plan.

## Progress log

<!-- one line per phase event: date, phase, status, commits, PR, review result -->
- 2026-12-13 VS0: in progress
- 2026-12-13 VS0.1 to VS0.3 done (7ead095, c7fe18b, 73daf6e)
- 2026-12-13 VS0.4: cases and spoken texts confirmed by the product manager, with their own talk as the test story
- 2026-12-13 VS0.5 done: criteria and data sets (2655f6b)
- 2026-12-13 VS0.6: criteria accepted by the product manager (68f55c3); `dev` with MP1 merged in (fb06a2a)
- 2026-12-13 VS0 reviewed (opus): no blocking findings, seven small ones handled, one question recorded for VS3. Done with the merge of its pull request
- 2026-12-13 VS0 merged (PR 39, 475a074)
- 2026-12-13 VS1 in progress. VS1.1: trial passed, `gemini-transcribe-1` confirmed ([report](./tests/vs1-1-word-times.md)); the product manager reworded the test story and chose its opening pictures
- 2026-12-13 VS1 planned in detail; `store: false` tried and accepted
- 2026-12-13 VS1.4b: the voice panel agreed by the product manager after a preview
- 2026-12-13 VS1 reviewed (opus, two rounds): six blocking findings fixed (e39cbdb), second round without any. Done with the merge of its pull request
- 2026-12-13 VS1 merged (PR 40, 9cd06f0)
- 2026-12-13 VS2 planned in detail; the deviations are listed in its phase file. The product manager judges the new step mode in preview B
- 2026-12-13 The product manager asked to test with sound from the first preview, and for a switch to turn it off: one preview with sound after VS2.5a replaces those of VS2.3b and VS2.4b
- 2026-12-13 First preview with sound, with the product manager's own recording of VS1.1: captions and animation are in sync with the voice ("this looks ok"). Not judged: the icons and the animation itself, which are "not what I expect, but in the right direction". VS2.5a done, VS2.5b starts
- 2026-12-13 VS2.5b: notices and *Match again* agreed by the product manager. VS2.7 (recording test in the app) is next; the code review runs meanwhile
- 2026-12-13 The product manager asked to run the plan to its end without approval stops and will test then. `origin/dev` with MP2 merged into the branch (28a75b4); review of VS2 running
- 2026-12-13 VS2 reviewed (opus, two rounds): two blocking findings fixed (f23dc8f), second round without any, number matching improved further. Done with the merge of its pull request. The test round of VS2.7 moves behind VS3
- 2026-12-13 VS2 merged (PR 43, 26fe16d)
- 2026-12-13 VS3 planned in detail and started; the deviations are listed in its phase file and change no scope
- 2026-12-14 VS3.1 to VS3.3 built, checked in the browser with invented sound and reviewed (opus): no blocking findings, six small ones fixed (28cca3a, read by the lead). Open: the test round (VS3.4) and the findings (VS3.5)
- 2026-12-14 VS3 merged (PR 44, 2192cb6). The test round is prepared: `test-voice-normal`, `test-voice-slow`, `test-quick-list`, and `test-icons-first` with the product manager's first recording (local, not committed)
- 2026-12-14 The product manager saw no voice and no sound: the app on port 3001 runs from another checkout, and recordings are git-ignored, so they stay in the checkout where they were made. No code was lost between the voice and the map pull requests (39 to 47 compared). *Play all* is on by default now, at their request
