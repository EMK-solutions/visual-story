import { encodeWav, MAX_VOICE_SECONDS, VOICE_SAMPLE_RATE } from '@/lib/wav';
import type { SpeechVoice } from '@/lib/narration';
import { googleSpeech } from './google';
import { SpeakError } from './types';

const SERVICE_TIMEOUT_MS = 180_000;

/** The script as one 16 kHz voice WAV. */
export async function speakText(text: string, voice: SpeechVoice): Promise<{ wav: Uint8Array; durationSeconds: number }> {
  const samples = await googleSpeech.speak(text, voice, AbortSignal.timeout(SERVICE_TIMEOUT_MS));
  const durationSeconds = samples.length / VOICE_SAMPLE_RATE;
  if (samples.length === 0 || durationSeconds > MAX_VOICE_SECONDS) {
    throw new SpeakError('bad-reply', "Google's answer had no usable sound. Try again.");
  }
  return { wav: new Uint8Array(encodeWav(samples)), durationSeconds };
}

export { SpeakError, type SpeakErrorKind } from './types';
