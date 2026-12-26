import type { SpokenWord } from '@visual-flow/story-core';

export type TranscribeErrorKind =
  | 'no-key'
  | 'bad-sound'
  | 'no-speech'
  | 'rate-limit'
  | 'timeout'
  | 'unreachable'
  | 'bad-reply'
  | 'failed';

/** An error whose message is safe to show to the user: no key, no text from the service. */
export class TranscribeError extends Error {
  readonly kind: TranscribeErrorKind;
  /** The service answered, so the request was probably paid. */
  readonly isAnswered: boolean;

  constructor(kind: TranscribeErrorKind, message: string, isAnswered = false) {
    super(message);
    this.name = 'TranscribeError';
    this.kind = kind;
    this.isAnswered = isAnswered;
  }
}

export interface SoundFile {
  bytes: Uint8Array;
  mimeType: string;
}

export interface TranscriptionService {
  id: string;
  /** Words in spoken order with the times the service gives; ends are not corrected yet. */
  transcribe(sound: SoundFile, signal: AbortSignal): Promise<SpokenWord[]>;
}
