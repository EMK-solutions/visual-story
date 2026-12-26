# SN0.3: Sound from files, and long recordings

Trial of 2026-12-24 with test files made from an existing recording of 47.6 s. Not tried: files straight from a phone or a camera.

## Sound out of videos in the browser

Mediabunny 1.66.8 in Chrome, to WAV with 16 kHz, mono, 16 bit. "Shift" is the sound against its source.

| File | Sound | Time | Shift |
|---|---|---|---|
| MP4, H.264 | AAC 48 kHz stereo | 0.6 s | 0 ms |
| MOV, HEVC (as from an iPhone) | AAC 44.1 kHz | 0.2 s | 0 ms |
| MOV, H.264 (as from a camera) | PCM 48 kHz stereo | 0.2 s | 0 ms |
| WebM, VP9 | Opus | 0.3 s | 0 ms |
| M4A | AAC | 0.2 s | 0 ms |
| MP3 | MP3 | 0.1 s | 30 ms |
| MP4 whose sound starts 0.5 s after the picture | AAC | 0.2 s | 20 ms |
| MP4, 10 minutes, **994 MB** | AAC | 3.8 s | 0 ms |

**Result: passed.** The browser used 74 MB for the file of 994 MB. The picture does not have to be decoded, so HEVC is no problem.

**A late start is lost in the WAV.** Its time 0 is the first sound, not the first picture. The offset is known (`getFirstTimestamp`) and has to be kept with the recording, or a video would later run out of step.

## Long recordings

Sent to `gemini-transcribe-1` as one request with the sound inside it. The correct times come from the short recordings the long one was made of, each transcribed alone.

| Sound | Size | Words found | Word starts: middle case, 95% | Time |
|---|---|---|---|---|
| 10 minutes, 19 different texts, WAV | 19.1 MB | 1,630 of 1,629 | 0.012 s, 0.062 s | 9 s |
| **15 minutes**: the same, slowed down, WAV | 28.7 MB | 1,632 of 1,629 | 0.03 s, 0.09 s | 12 s |

The error does not grow towards the end. **Result: 15 minutes per recording, as WAV in one request.** No other format and no upload service is needed.

**The same sound twice in one request goes wrong.** In sounds that held the same recording two or three times, the repeats got the times of the first pass or were left out. So every recording is transcribed by itself, never the joined sound of a story.

## Cost of both trials

About 14 minutes of generated speech and 80 minutes of transcription: roughly $0.45 at list prices (estimated from lengths, not read from a bill).
