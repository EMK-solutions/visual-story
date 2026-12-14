# TS0.4: is the generated voice good enough?

Trial of 2026-12-14, before any product code. The four test scripts (`apps/story/scripts/script-*.narration.md`) in three voices of Google `gemini-3.8-flash-tts`, each script as one request, then transcribed with `gemini-transcribe-1`. One more request held three scripts together, to try a long text. The sounds and the raw answers are not in the repository.

**Result: go on with Google. One check failed, at one word; TS1 corrects word starts from the sound.** The product manager picked **Sulafat** as the default voice.

| Check | Pass mark | Result |
|---|---|---|
| Speech segments found | all | All, in all 13 sounds |
| Words added or left out | none | None in the 12 samples (numbers are written as figures: "30", "%"). In the long text "joins a team" was transcribed as "joins the team"; whether the voice or the transcript is wrong is not settled |
| Word start, middle case | 0.1 s | 0.08 s |
| Word start, worst case | 0.25 s | **0.42 s: failed.** 3 of 260 are over the mark, all at the "and" after "thirty days," in `script-first-weeks` |

## How it was measured

260 word starts that follow a silence of at least 0.15 s, found by a program (the level rises above -38 dB). **Not marked by hand**, as the plan asked. Words in the middle of a phrase are not covered.

The three misses have one cause: the service lets the word start inside the pause before it. Moving a start that lies in a silence to the end of that silence repairs two of them and makes none worse. The third (Sulafat, 0.42 s) stays, because a soft sound fills a part of the pause. TS1 should try to repair it as well.

## Pace of *Local AI Media Library*

| | Length | Words per minute | Time in pauses (0.2 s or longer) |
|---|---|---|---|
| Recording of the product manager | 47.6 s | 142 | 12.8 s |
| **Sulafat** | 40.7 s | 160 | 9.3 s |
| Achird | 37.7 s | 171 | 7.3 s |
| Charon | 37.2 s | 174 | 6.9 s |

## What the next steps must handle

| Finding | Consequence |
|---|---|
| `response_format.sample_rate` is refused (400, "invalid argument"), although the docs show it. The sound is 24 kHz mono WAV | TS1.2 converts it to 16 kHz (with a low-pass filter) before it is saved or transcribed |
| `store: false` works | Always send it |
| 34 to 45 s of speech take 9.5 to 12 s to make, 122 s take 30 s; the transcription 1 to 3 s | The lab shows progress; the request needs a timeout well above 30 s |
| One request of 122 s works, with all segments found | No cutting at paragraphs within the planned length of 2 minutes |
| A segment can start with a small word after a pause, and that is where starts were wrong | TS1 corrects starts in `transcribe/`, next to the ends |

## Price

25 audio tokens per second at $9 per million: about $0.014 per minute, $0.027 from 1 January 2027. The whole trial (about 10 minutes of speech and its transcription) is about $0.17 on the paid tier, nothing on the free tier. Token counts come from the answers; prices were read second-hand from [Google's price page](https://aistudio.google.com/docs/pricing).

## After the correction (TS1.2a)

The correction in `apps/story/src/lib/server/transcribe/word-starts.ts`, run on the same 13 sounds and measured at the same 260 places: worst case 0.18 s (was 0.42 s), no start over 0.25 s (was 3). The middle case is below 0.01 s, but that says little: the correction and the measurement both look for the end of a silence. Words in the middle of a phrase are neither changed nor measured.
