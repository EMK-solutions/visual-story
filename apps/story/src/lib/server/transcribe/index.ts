import { transcriptSchema, type SpokenWord, type Transcript } from '@visual-flow/story-core';
import { MAX_VOICE_SECONDS, readVoiceWav } from '@/lib/wav';
import type { UsageMeter } from '../usage/usage-meter';
import { transcriptionMicros } from '../usage/voice-cost';
import { googleTranscription } from './google';
import { TranscribeError } from './types';
import { correctWordEnds, tidyWords } from './word-ends';
import { correctWordStarts } from './word-starts';

/** The time limit for a sound of up to `MAX_VOICE_SECONDS`; it grows with a longer one. */
const SERVICE_TIMEOUT_MS = 120_000;
const WAV_MIME_TYPE = 'audio/wav';

export interface TranscribeResult {
  service: string;
  transcript: Transcript;
}

const timeLimit = (seconds: number): number => Math.ceil(SERVICE_TIMEOUT_MS * Math.max(1, seconds / MAX_VOICE_SECONDS));

/** The words the service hears, as one operation of the meter. Every answer costs the same, also one without usable words. */
async function countedWords(bytes: Uint8Array, seconds: number, meter: UsageMeter): Promise<SpokenWord[]> {
  const micros = transcriptionMicros(seconds);
  const request = { feature: 'transcription', mostMicros: micros, details: { provider: 'google', model: googleTranscription.id } } as const;
  return meter.run(request, async (paid) => {
    try {
      const words = await googleTranscription.transcribe({ bytes, mimeType: WAV_MIME_TYPE }, AbortSignal.timeout(timeLimit(seconds)));
      paid(micros);
      return words;
    } catch (error) {
      if (error instanceof TranscribeError && error.kind === 'bad-reply') paid(micros);
      throw error;
    }
  });
}

/** Reads a voice WAV, has the service transcribe it, and corrects the word starts, then the ends, from the sound. */
export async function transcribeWav(bytes: Uint8Array, meter: UsageMeter, maxSeconds = MAX_VOICE_SECONDS): Promise<TranscribeResult> {
  const read = readVoiceWav(bytes, maxSeconds);
  if (!read.ok) throw new TranscribeError('bad-sound', read.reason);
  const { sound } = read;
  const words = await countedWords(bytes, sound.durationSeconds, meter);
  if (words.length === 0) {
    throw new TranscribeError('no-speech', 'No words were found in the recording. Listen to it, check the microphone and record again.');
  }
  const corrected = correctWordEnds(correctWordStarts(tidyWords(words, sound.durationSeconds), sound), sound);
  const checked = transcriptSchema.safeParse({ words: corrected, durationSeconds: sound.durationSeconds });
  if (!checked.success) throw new TranscribeError('bad-reply', "Google's answer had no usable word times. Try again.");
  return { service: googleTranscription.id, transcript: checked.data };
}

export { TranscribeError, type TranscribeErrorKind } from './types';
