# Voice in the Storyboard studio (SN): master plan

Plan folder: `docs/product-modules/story/plans/studio-voice/`
Status: in progress (accepted by the product owner 2026-12-24)
Auto-merge: all automatically (the one pull request is squash-merged into `dev` when CI is green)

## Execution

- Base: `dev` · Branch: `feat/studio-voice` · Worktree: `C:\EMK-Dev\VisualStory-studio-voice`
- **One pull request at the end**, one commit per step in between. All phases share the branch.
- Before the pull request, and at the start of a phase when `dev` has moved: merge `origin/dev` in and check again
- Check: `pnpm check`
- Commits: `feat(story): <what> (SN<n>.<m>)` (or `docs`, `test`, `refactor`), body says why, attribution lines of the session
- Pull request and merge: `.claude/skills/ship-to-dev/SKILL.md` steps 3 to 6; never into `main`
- Checkpoints: blocking findings, and **product questions or changes of scope go to the product owner**
- Paid calls: **speech only** (generated voice, transcription), kept under $1 in total. No drawing model and no scene-proposal model is called; those parts are tested with invented answers
- Test recordings: the product owner's existing ones in `apps/story/scripts/*.voice.wav`, and test videos made from them on this computer. Never committed
- Release `dev` → `main`: a separate request

## Goal

A storyboard gets a voice, in any of these ways, and mixed if the author wants:

1. **Generated** from the script.
2. **Recorded in the app.**
3. **Uploaded**: sound files, or videos such as a talking head, whose sound is extracted.

An author's recording may cover one scene or several, and a story may consist of several recordings in a sequence. The script can come from the recordings: transcribed, then split into scenes by hand or by an AI proposal.

Recordings are taken as final. Cutting pauses and retakes comes later ([plan 3](#follow-up-plans)).

## What exists

| Built, in the Script lab | Missing for the studio |
|---|---|
| Recorder, 16 kHz WAV (`components/lab/use-recorder.ts`, `recording.ts`) | It holds one recording per story, up to 5 minutes |
| Generated voice (`lib/server/speak/`), up to 360 words | Longer stories; making one scene again |
| Transcription with a time per word (`lib/server/transcribe/`) | Several recordings; English is fixed |
| Words matched to lines (`matchVoice`): pictures, captions and named items follow the voice | A transcript made of several recordings |
| The sound as the clock of the player (`useMediaPlayhead`) | Review always plays on estimated time |
| Script cut into segments (`splitSegments`) | Scenes from a transcript |

So the timing engine can stay. The new part is **how recordings, scenes and script relate**, and the pages for it.

## The main choice: how recordings relate to scenes

| | A. One sound for the whole story | B. One sound per scene | C. Recordings, and scenes that use parts of them |
|---|---|---|---|
| How | As in the lab today | Every scene has its own file | A recording is kept whole. Each scene refers to one or more parts of it: *recording 2, from 0:14 to 0:41* |
| Recording over several scenes | Yes | Must be cut into files | Yes |
| Several recordings | Must be joined first | Yes | Yes |
| Move or delete a scene | The sound no longer fits | Works | Works: its part goes along |
| Change words in one scene | Whole voice again | That scene only | That scene only |
| Split a scene | Works | Cut the file | Divide the part |
| Mix generated and recorded | No | Yes | Yes |
| Cut pauses later | New file | New file | Change the part; the recording stays |
| Show the speaker's video later | One video only | Cut the video | The same parts apply to the video |

**Recommendation: C.** It is the only option that covers recordings over several scenes and still lets the author reorder and change single scenes. For playing, code joins the parts in scene order into one sound and one transcript, so the matcher and the player's clock are reused.

```
 Recordings            Scenes (their order is the story's order)        Playing one version
 ┌ 1 intro.mp4   ┐ ──▶ Scene 1   rec 1  0:00–0:21                  ┐
 └               ┘ ──▶ Scene 2   rec 1  0:21–0:48                  │    one sound
 ┌ 2 microphone  ┐ ──▶ Scene 3   rec 2  0:00–0:32                  ├──▶ one transcript ──▶ matchVoice
 ┌ 3 generated   ┐ ──▶ Scene 4   rec 3  0:00–0:12                  ┘
```

### Other choices

| Question | Options | Recommendation |
|---|---|---|
| Generated voice: per scene or whole script? | Whole: one tone, but at most 360 words, and one changed word makes everything again. Per scene: only changed scenes, any length, but the tone may vary | **Per scene, if the trial in P0 sounds even.** Else blocks of neighbouring scenes. The data model takes both. This differs from ADR-006, which was made before the studio had scenes |
| Which is right when script and recording differ? | The script; the recording; ask | **The script is never changed silently.** A scene is marked *Words differ*, with *Use the recorded words* or *Record again* |
| Who splits a transcript into scenes? | One scene per recording; by hand; AI | **All three.** One scene per recording is the start and costs nothing. The AI answers with segment numbers and titles only, so it cannot change words (as in ADR-006) |
| Where is sound taken out of a video? | Browser API `decodeAudioData`: loads the whole file into memory. Mediabunny in the browser: reads piece by piece, new package (MPL-2.0). `ffmpeg` on the server: robust, but needs a worker when hosted | **Mediabunny.** Its documentation covers dropping the video, 16 kHz mono and WAV; P0 tries real phone and camera files |
| Keep the original file? | Sound copy only; both | **Both.** 16 kHz is for transcription and preview. Export and the speaker's video need the original |
| Where in the studio? | A step of its own; inside *Script*; inside *Review* | **Inside *Script*,** since a recording can be where the script comes from. Playing is in *Review* |
| Per variant or shared? | — | **Shared by all variants**, as ADR-016 foresaw. Each version gets its own timing from it |

## What the author sees

**Script** gets a *Voice* entry under the scene list. It opens in place of the scene, as *Import or copy the script* does.

```
┌ Scenes            ┐ ┌ Voice                                                            Done ┐
│ 1 Why now    0:21 │ │ [ Generate voice ]   [ Record ]   [ Upload sound or video ]           │
│   my voice        │ │                                                                       │
│ 2 The plan   0:27 │ │ Recordings                                                            │
│   my voice        │ │ ⠿ 1  intro.mp4      0:48   ▶   scenes 1–2                          ⋯  │
│ 3 Costs      0:32 │ │ ⠿ 2  Microphone     0:32   ▶   scene 3 · 4 words differ            ⋯  │
│   4 words differ  │ │                                                                       │
│ 4 Next steps  ~12 │ │ Scene 4 has no voice yet.   [ Generate it ]  [ Record it ]            │
│   no voice yet    │ │                                                                       │
│ Voice · 3 of 4    │ │ ▶ Play all 1:20                                                       │
└───────────────────┘ └───────────────────────────────────────────────────────────────────────┘
```

**From recordings to scenes.** An empty storyboard offers a fourth way to start: *Start from recordings*.

1. Add recordings and put them in order.
2. *Get the script*: the text appears by recording, cut into sentences.
3. Split it: click between two sentences to start a scene there, or press *Propose scenes*. Drag or remove a break, change a title, correct a misheard word.
4. *Make scenes*. Nothing in the storyboard changes before this.

```
 Recording 1 · intro.mp4
 ── Scene 1: Why now ───────────────────────────────────────────── [title] [join]
 ▶ 0:00  Every month we lose two days to the same report.
 ▶ 0:06  Here is where that time goes.
 ── Scene 2: The plan ──────────────────────────────────────────── [title] [join]
 ▶ 0:21  We start with three changes.
                                 + start a scene here
 ▶ 0:27  The first is the import.
```

**Recording an existing script.** The author reads one scene or several in a row. The words are matched to the script, and each scene gets its part. A recording added later never replaces another without a question.

**Review** gets *With voice* under *Play as*, for storyboards and animated drafts, with captions and a sound switch. Scenes without a voice play silently for their estimated time.

## Data

The voice has its own file, so autosave of the script and long voice jobs cannot overwrite each other, and the storyboard's stored format does not change.

```
apps/story/storyboards/<id>/voice/
  voice.json            recordings, and the parts each scene uses
  r1.wav                16 kHz mono, for transcription and preview
  r1.words.json         words with times
  r1.original.mp4       as it came
```

```ts
interface StoryVoice {
  schema: 1;
  recordings: Recording[];                    // in the author's order
  scenes: Record<string, SceneVoice>;         // by scene id
}
interface Recording {
  id: string;                                 // 'r1', never used again
  source: 'generated' | 'microphone' | 'sound-file' | 'video-file';
  name: string;
  durationSeconds: number;
  spokenText?: string;                        // generated: what was read, to see that it is out of date
  voiceName?: string;
}
interface VoicePart { recordingId: string; fromSeconds: number; toSeconds: number }
interface SceneVoice {
  generated?: VoicePart[];                    // both are kept, so the author can switch back
  own?: VoicePart[];
  use: 'generated' | 'own';
}
```

- **State of a scene** (*fits*, *4 words differ*, *no voice yet*) is worked out from its words and its parts, never stored.
- **Neighbouring parts of one recording** join without a gap. Between different recordings code leaves a short pause.
- **Moving or deleting a scene** needs no change of the voice, because parts are found by scene id. A duplicated scene gets a copy of the parts.
- **Playing a version** uses the scenes that version has, in its order, so older versions play too. Their timing is worked out when they play and not stored.

New engine code in `packages/story-core/src/voice/`: `parts.ts` (join parts into one transcript, cut and divide parts), `assign.ts` (which words of a recording belong to which scene), `scene-breaks.ts` (transcript to segments and scenes, checks for a proposal). The joined sound is made in `apps/story`.

## Phases

Each phase ends with a green `pnpm check`, updated docs, and something to try.

| Phase | Status | Phase file | Detail | Review | Implementer | Blocking questions |
|---|---|---|---|---|---|---|
| P0 | done | `P0-decisions-and-trial.md` | ready | verify-only | lead | none |
| P1 | done | `P1-engine-and-storage.md` | ready | opus | opus | none |
| P2 | done | `P2-generated-voice.md` | ready | opus | sonnet | answered in P0: per scene |
| P3 | in review | `P3-recordings.md` | ready | opus | opus | none |
| P4 | in review | `P4-script-from-recordings.md` | ready | opus | opus | none |
| P5 | in review | `P5-scene-proposal.md` | ready | opus | sonnet | none |
| P6 | in progress | `P6-timing-and-close.md` | ready | opus | sonnet | none |

### P0 — Decisions and trial

1. ADR-018 *Recordings and the scenes that use them*; product doc `studio-voice.md` with user stories and criteria.
2. **Trial of the generated voice**: two stories, whole and scene by scene, same voice. The product owner listens.
3. **Trial of files**: test videos in the common formats (MP4, MOV, WebM) made from existing recordings, a sound file, a recording of about 10 minutes. Checked: extraction, memory, word times, how a long sound has to be sent.

Done when: the options above are confirmed or changed by what was heard and measured. 

### P1 — Engine and storage

1. Parts, joined transcript and scene assignment in `story-core`, tested with the existing voice data sets.
2. `voice.json`, its files and routes, under a queue as storyboards have.
3. Recorder, transcription and speech code moved out of `lab/` where both pages use it. The lab works as before.

Done when: tests show that joined recordings give the same beat times as the same sound in one piece; scenes can be moved, duplicated and deleted with their voice; requests to the drawing models are byte-identical.

### P2 — Generated voice, heard in Review

1. *Voice* panel with *Generate voice*: all scenes, or only those without one or out of date. Estimate before, progress during.
2. Voice states in the scene list; play one scene or all.
3. *With voice* in Review for storyboards and animated drafts.

Done when: a story longer than 360 words plays with voice and captions; a word changed in one scene makes only that scene's voice again. **First version worth using.**

### P3 — Recordings for an existing script

1. *Record* and *Upload sound or video*, several files at once, order by dragging.
2. Transcribe, assign to scenes, show the assignment before it is kept.
3. *Words differ*: *Use the recorded words*, *Record again*, or leave it.
4. Switch a scene between its generated and its own voice.

Done when: three recordings, one of them a video covering two scenes, voice a five-scene story, and one scene can keep its generated voice.

### P4 — Script from recordings

1. *Start from recordings*, and *Add scenes from a recording* in a story that has scenes.
2. The transcript page: breaks by hand, titles, corrected words, playing from a sentence.
3. *Make scenes*: words, titles and parts in one step. Existing scenes stay.

"um" and similar sounds are left out of the script and stay in the sound.

Done when: a storyboard made only from recordings reaches *Review* and plays with them, without a text ever being pasted.

### P5 — AI proposes the scenes

1. The model gets numbered segments, their seconds, the pauses and the goal from *Brief*. It answers with the first segment of each scene and a title.
2. Code checks the answer (every segment once, in order) and asks again when it has faults, as other runs do.
3. The proposal appears as breaks on the page of P4, to change before *Make scenes*. Optional: a first *What the scene shows* per scene.
4. The same button in *Import or copy the script*, for a pasted text without scenes.

Done when: invented answers, good and faulty, give the right breaks, and the words are always the recorded ones. How good real proposals are is judged by the product owner in normal use.

### P6 — The pictures know the voice's timing

1. Requests for key frames and animated drafts carry the real seconds of each segment in place of the estimate. Without a voice they stay byte-identical.
2. The whole way in the browser with real recordings and stored key frames; no drawing model is called.
3. Docs, statuses, feature map, ADR-018 accepted.

Done when: a storyboard with a generated and one with a recorded voice play from *Script* to *Review*. The product owner's own test follows the merge.

**Order.** P2 comes first because it tests the whole way with the least new interface. If your own recordings matter more, P3 and P4 can come before P2; *With voice* in Review then moves with them. P5 can be left out without loss for the rest.

## Follow-up plans

| Plan | Contents | Why separate |
|---|---|---|
| **2. The speaker's video in the picture** | The video in place of the placeholder of [room for a speaker](../../speaker-room.md), cut by the same parts; crop to the slot; a fast preview copy; sound and lips in step | Layouts, playing several cuts and video formats are work of their own. It needs P3 only |
| **3. Edit recordings** | Shorten pauses, remove "um" and retakes, move the ends of a part, replace one sentence, even out loudness | You named it as later. Parts already allow it without touching the recordings |

Later: other languages (a voice per language, ADR-016), export with sound, storage in Supabase and R2 (M5).

## Not in this plan

Several speakers, live transcription, a timeline editor with tracks, music, cloned voices, changing the text of a recording by a generated voice.

## Risks

| Risk | Handling |
|---|---|
| A generated voice sounds different from scene to scene | Heard in P0, before anything is built on it; blocks of scenes as the fallback |
| Long recordings make more scenes than one run can draw: a run takes 12 scenes and 80 segments, and one answer may get too long above about 20 segments | *Create* already works on ticked scenes; P4 says how many runs a story needs |
| A video the browser cannot read | A clear message, and uploading the sound alone as the way out |
| Free speech differs from any script, so sentences are long and loose | The breaks can be placed between any two segments; P4 is tried with an unscripted recording |
| Google may use sound sent with a free key to improve its products | Said beside the buttons. Only sound is sent, never the video |
| Recordings are lost with a deleted worktree, as storyboards are today | Same folder and same rule as the storyboard; shown in the docs |

## Decisions

By the product owner, 2026-12-24.

| # | Question | Decision |
|---|---|---|
| 1 | Recordings with parts per scene (option C)? | Yes |
| 2 | Generated voice first, or own recordings? | Generated first |
| 3 | The speaker's video as a plan of its own? | Yes; the original files are kept from P3 on |
| 4 | Limit per recording | 15 minutes, confirmed in P0 |
| 5 | Mediabunny for sound from videos? | Yes, passed in P0 |
| 6 | Pull requests | One at the end, commits per step, merged automatically |
| 7 | Trials with paid models | Speech only |
| 8 | A generated recording that was replaced and that no scene uses | Deleted with its files. Own recordings are never removed automatically |
| 9 | Limits | 200 recordings per storyboard, 60 minutes of joined sound, 4 GB per original file |
| 10 | How Review opens when there is a voice | On *With voice*, paused |
| 11 | Another of the three generated voices is chosen | All generated scenes are made again; own recordings stay |
| 12 | *With voice* without a voice | Not shown |
| 13 | Product questions from P3 on | The lead's recommendation is taken without asking; the product owner fine-tunes after testing by hand. Every such choice is listed here |
| 14 | A file covers a scene that already has an own voice | Not ticked; a scene chosen to be recorded again is ticked |
| 15 | After *Stop* | The author listens first, then *Use this recording* |
| 16 | *Use the recorded words* | The differences are shown before; no extra *Undo* |
| 17 | Scenes from recordings (P4) | The page starts with one scene per recording; scenes are started at a sentence and joined, not dragged; new scenes come after the last one; recordings already in use are not ticked; more choices under *Choices* in the phase file |
| 18 | AI proposal (P5) | Titles and breaks only, with the storyboard's own model; a pasted script opens the same page and adds scenes; more choices under *Choices* in the phase file |
| 19 | Real timing (P6) | All runs of a model get the measured seconds, updates too; a new voice alone does not make a scene *Script changed*; more choices under *Choices* in the phase file |
| 20 | A microphone recording that cannot be converted | The browser's own file is kept, with *Try again* and *Save the file* |
| 21 | Words that fit two scenes equally | The scene without an own voice, then the first |
| 22 | *Record again* | The earlier recording stays beside the new one until the author uses or throws away one; at most two wait |
| 23 | *Propose scenes* when the cost cannot be estimated | It can be pressed; the page says where the words go |

## Sources

- [Gemini transcription](https://aistudio.google.com/docs/transcribe): length, word times, sound formats (read 2026-12-24; no limit for the size of one request found)
- [Mediabunny: converting](https://mediabunny.dev/guide/converting-media-files) and [formats](https://mediabunny.dev/guide/supported-formats-and-codecs) (read 2026-12-24)
- [ADR-005](../../../../technical-architecture/adr-005-voice-drives-the-story.md), [ADR-006](../../../../technical-architecture/adr-006-script-to-draft.md), [ADR-015](../../../../technical-architecture/adr-015-speaker-layouts.md), [ADR-016](../../../../technical-architecture/adr-016-story-variants.md)

## Progress log

- 2026-12-24 Plan accepted; worktree and branch created from `dev` (8074869d). P0 in progress
- 2026-12-24 P0 done: ADR-018, product doc, trials passed ([voice](./tests/sn0-voice-trial.md), [files](./tests/sn0-file-trial.md)); check green
- 2026-12-24 P1 planned in detail and started
- 2026-12-24 P1 built (SN1.1 to SN1.15), check green, in review; P2 planned in detail and started
- 2026-12-24 P1 done: review without blocking findings, 7 nits fixed (8f6a2aaf)
- 2026-12-24 P2 built (SN2.1 to SN2.15), browser check done; review: 2 blocking, 10 nits, being fixed; P3 planned in detail and started
- 2026-12-24 P4 and P5 planned in detail; the parts that share no files with P3 start early
- 2026-12-24 P2 done: second review without blocking findings; its small points are fixed beside P3
- 2026-12-24 P3 built, gate green, browser check done; review: 1 blocking, 9 nits, 1 plan note, being fixed; P4 and P6 (timing) under way
- 2026-12-24 P4, P5 and P6 built. Reviews: P3 needed three rounds (lost takes, similar sentences), P4 two, P5 one. Every criterion seen in the browser; speech for about $0.50 in the whole plan
