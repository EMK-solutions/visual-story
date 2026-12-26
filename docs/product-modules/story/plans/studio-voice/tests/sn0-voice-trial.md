# SN0.2: Does a voice made scene by scene sound even?

Trial of 2026-12-24. Two scripts of four scenes each (*warehouse* and *first weeks*), read by Google `gemini-3.8-flash-tts`, voice Sulafat: once as one request, once with a request per scene.

**Result: go on scene by scene.** The scenes made alone differ from each other no more than the scenes within one sound. This is measured, not yet judged by ear by the product owner.

| | One request | A request per scene |
|---|---|---|
| Pitch of the scenes (median), warehouse | 203 to 222 Hz | 195 to 222 Hz |
| Pitch of the scenes, first weeks | 190 to 213 Hz | 205 to 216 Hz |
| Loudness, warehouse | -19.9 to -19.6 dB | -20.7 to -19.4 dB |
| Loudness, first weeks | -20.3 to -19.3 dB | -21.8 to -19.5 dB |
| Words per minute, warehouse | 140 to 225 | 138 to 203 |
| Words per minute, first weeks | 182 to 226 | 173 to 210 |
| Time to make, 40 to 45 s of speech | 11 to 13 s | 3 to 6 s per scene, side by side |

## What the next steps must handle

| Finding | Consequence |
|---|---|
| Loudness differs a little more between scenes made alone: up to 2.3 dB | Can be evened out when parts are joined, if it is heard |
| A generated scene starts and ends almost without silence (0 to 0.3 s) | Code adds the pause between two recordings |
| 10 requests at once worked, 15 at once were refused (429), and worked again after about a minute | The queue sends few requests at a time, waits and repeats after a refusal, and keeps every scene that is done |
