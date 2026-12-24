import type { SpeechVoice } from '@/lib/narration';

export type SpeakErrorKind = 'no-key' | 'rate-limit' | 'timeout' | 'unreachable' | 'bad-reply' | 'failed';

/** Its message is safe to show: no key, no script, no text from the service. */
export class SpeakError extends Error {
  readonly kind: SpeakErrorKind;

  constructor(kind: SpeakErrorKind, message: string) {
    super(message);
    this.name = 'SpeakError';
    this.kind = kind;
  }
}

export interface SpeechService {
  id: string;
  /** Mono samples from -1 to 1 at VOICE_SAMPLE_RATE. The adapter converts what its service sends. */
  speak(text: string, voice: SpeechVoice, signal: AbortSignal): Promise<Float32Array>;
}
