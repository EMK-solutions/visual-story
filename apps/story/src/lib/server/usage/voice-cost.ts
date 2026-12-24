/** What the voice costs, in micros (millionths of a US dollar), from the seconds of the sound. Both prices: aistudio.google.com/docs/pricing, read 2026-12-24. */

/** `gemini-3.8-flash-tts` from 1 January 2027: 18 dollars per million audio tokens, 25 tokens a second. Half of it before. The words to read cost about 1 percent of this and are not counted. */
export const SPEECH_USD_PER_MINUTE = 0.027;
/** `gemini-transcribe-1`. */
export const TRANSCRIPTION_USD_PER_MINUTE = 0.0032;

const SECONDS_PER_MINUTE = 60;
const MICROS_PER_USD = 1_000_000;
/** Keeps a rounding error of the multiplication from adding a micro. */
const EPSILON = 1e-6;

const microsFor = (seconds: number, usdPerMinute: number): number =>
  Math.max(0, Math.ceil((seconds / SECONDS_PER_MINUTE) * usdPerMinute * MICROS_PER_USD - EPSILON));

/** A generated voice of this length, rounded up. */
export const speechMicros = (seconds: number): number => microsFor(seconds, SPEECH_USD_PER_MINUTE);

/** The words of a sound of this length, rounded up. */
export const transcriptionMicros = (seconds: number): number => microsFor(seconds, TRANSCRIPTION_USD_PER_MINUTE);
