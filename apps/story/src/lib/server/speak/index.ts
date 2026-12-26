import { encodeWav, MAX_VOICE_SECONDS, VOICE_SAMPLE_RATE } from '@/lib/wav';
import type { SpeechVoice } from '@/lib/narration';
import type { UsageMeter } from '../usage/usage-meter';
import { speechMicros } from '../usage/voice-cost';
import { googleSpeech } from './google';
import { SpeakError } from './types';

const SERVICE_TIMEOUT_MS = 180_000;

/** What an answer that cannot be used costs: the most, when the length of its sound is not known. Nothing without an answer. */
function countUnusable(error: unknown, paid: (micros: number) => void): void {
  if (error instanceof SpeakError && error.answer) paid(speechMicros(error.answer.seconds ?? MAX_VOICE_SECONDS));
}

/** The script as one 16 kHz voice WAV. One operation of the meter; a sound that cannot be used is counted too. */
export async function speakText(text: string, voice: SpeechVoice, meter: UsageMeter): Promise<{ wav: Uint8Array; durationSeconds: number }> {
  const request = { feature: 'voice', mostMicros: speechMicros(MAX_VOICE_SECONDS), details: { provider: 'google', model: googleSpeech.id } } as const;
  const samples = await meter.run(request, async (paid) => {
    try {
      const sound = await googleSpeech.speak(text, voice, AbortSignal.timeout(SERVICE_TIMEOUT_MS));
      paid(speechMicros(sound.length / VOICE_SAMPLE_RATE));
      return sound;
    } catch (error) {
      countUnusable(error, paid);
      throw error;
    }
  });
  const durationSeconds = samples.length / VOICE_SAMPLE_RATE;
  if (samples.length === 0 || durationSeconds > MAX_VOICE_SECONDS) {
    throw new SpeakError('bad-reply', "Google's answer had no usable sound. Try again.");
  }
  return { wav: new Uint8Array(encodeWav(samples)), durationSeconds };
}

export { SpeakError, type SpeakErrorKind } from './types';
