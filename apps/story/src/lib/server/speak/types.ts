import type { SpeechVoice } from '@/lib/narration';

export type SpeakErrorKind = 'no-key' | 'rate-limit' | 'timeout' | 'unreachable' | 'bad-reply' | 'failed';

/** What is known of an answer that cannot be used. */
export interface UnusableAnswer {
  /** The length of its sound; undefined when it cannot be told. */
  seconds?: number;
}

/** Its message is safe to show: no key, no script, no text from the service. */
export class SpeakError extends Error {
  readonly kind: SpeakErrorKind;
  /** Set when the service answered, so that the request was probably paid. */
  readonly answer: UnusableAnswer | undefined;

  constructor(kind: SpeakErrorKind, message: string, answer?: UnusableAnswer) {
    super(message);
    this.name = 'SpeakError';
    this.kind = kind;
    this.answer = answer;
  }
}

export interface SpeechService {
  id: string;
  /** Mono samples from -1 to 1 at VOICE_SAMPLE_RATE. The adapter converts what its service sends. */
  speak(text: string, voice: SpeechVoice, signal: AbortSignal): Promise<Float32Array>;
}
