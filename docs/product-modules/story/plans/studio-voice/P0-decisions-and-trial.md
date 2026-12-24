# P0: Decisions and trial

Master plan: [master-plan.md](./master-plan.md) · Status: done

## Context

Settles, before anything is built, whether a voice made scene by scene sounds even, and whether sound can be taken out of videos in the browser. Records the decision that scenes use parts of recordings.

## Steps

### [x] P0.1 Plan files
- Files: `master-plan.md`, this file
- Acceptance: links resolve

### [x] P0.2 Trial of the generated voice
- Two scripts, each as one request and as one request per scene, voice Sulafat
- Measured per scene: pitch (median), loudness, words per minute; the spread between scenes made alone is compared with the spread between the same scenes inside the whole sound
- The joined sounds are kept for the product owner to listen to, outside git
- Report: `tests/sn0-voice-trial.md`

### [x] P0.3 Trial of files
- Test files made with ffmpeg from existing recordings: MP4 (H.264, AAC 48 kHz stereo), MOV, WebM (VP9, Opus), M4A, MP3; one video whose sound starts later than its picture; one of about 10 minutes and several hundred MB
- Mediabunny in Chrome: 16 kHz mono WAV, compared with the source; time and memory
- One recording of about 10 minutes sent to the transcription service: which size and format is accepted, word times compared with those of the short original
- Report: `tests/sn0-file-trial.md`

### [x] P0.4 ADR-018 and product doc
- Files: `docs/technical-architecture/adr-018-recordings-and-scene-parts.md` with its row in `architecture-decisions.md`; `docs/product-modules/story/studio-voice.md` (user stories, criteria); links in the story README, `voice.md`, `storyboard-studio.md`, `roadmap.md`; Feature map row in `AGENTS.md`
- Acceptance: `pnpm check`

## Deviations from the master plan

None. The generated voice was measured; the product owner has not listened to it yet.

## Review

Verify-only.
