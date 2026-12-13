# VS1.1: how exact are the word times?

Trial of 2026-12-13, before any voice code. One recording of *Local AI Media Library* ([text](../P0-use-cases.md#spoken-texts)) by the product manager: 47.6 s, 105 words, converted from M4A to 16 kHz mono WAV (1.5 MB). The recording and the raw responses are not in the repository.

**Result: passed. `gemini-transcribe-1` is confirmed.**

| | Pass mark | `gemini-transcribe-1` | `whisper-1` (comparison) |
|---|---|---|---|
| Start of a word, middle case | 0.1 s | **0.03 s** | 0.19 s |
| Start of a word, worst case | 0.25 s | **0.11 s** | 0.54 s |
| Words off by more than 0.25 s | – | 0 of 23 | 8 of 23 |
| Time to answer | – | 3.1 s | 3.7 s |

## How it was measured

The starts of 23 words were marked on the sound: 20 words that follow a silence of at least 0.15 s (where the level rises above -38 dB), and three words in the middle of a phrase, read from a spectrogram. One mark was corrected by eye, because a breath came before the word. Words in the middle of a phrase are the less certain part: only three were marked. Over all 105 words the two services differ by 0.08 s in the middle case.

## What the next steps must handle

| Finding | Consequence |
|---|---|
| **Word ends are not usable as they come.** Google lets a word last until the next one starts, also across a pause: "worked" ends 2.0 s after its sound does | VS1.2 corrects the ends from the sound: a word that is followed by a silence ends where the silence starts. Captions need it ("no word is marked in a silence") |
| **A speaker changes small words without noticing.** Several words of the script were left out and one was added; both services agree on them | The matcher (VS2.1) must accept missing and added small words inside a line |
| The WAV can be sent inside the request; no upload step is needed. This is not documented for this model, but it works | Five minutes of WAV are about 13 MB in the request. The documented limit for requests with audio is 20 MB |
| Both services write the text as a running text with their own sentence ends | Lines come only from the matcher, never from the service's punctuation |

## Request and price

Send `store: false` too. Without it Google keeps each request, sound included: 1 day on the free tier, 55 days on the paid tier. It was tried after the trial with a computer voice: it works, and the answer is the same in form.

`POST https://generativelanguage.googleapis.com/v1beta/interactions` with the header `x-goog-api-key` and a body with `model`, `input: [{ type: 'audio', data, mime_type: 'audio/wav' }]` and `generation_config.transcription_config: { mode: { type: 'verbatim', timestamp_granularities: ['word'] }, language_codes: ['en-US'] }`. The words are in `steps[].content[].annotations[]` with `type: 'word_info'`, `text`, `start_offset` and `end_offset` (text such as `"1.480s"`).

Price on the paid tier: about $0.0032 per minute (Google's price page, 2026-12-13). The free tier costs nothing, but Google may use its content to improve products.
