import { NextResponse } from 'next/server';
import { usageFailure } from '../usage/usage-meter';
import { TranscribeError, type TranscribeErrorKind } from './types';

const STATUS: Record<TranscribeErrorKind, number> = {
  'no-key': 401,
  'bad-sound': 400,
  'no-speech': 422,
  'rate-limit': 429,
  timeout: 504,
  unreachable: 502,
  'bad-reply': 502,
  failed: 502,
};

/** The answer of a route when a transcription failed, or the credits do not allow it. Says nothing about an error that is not the service's. */
export function transcribeFailure(error: unknown): NextResponse {
  const refused = usageFailure(error);
  if (refused !== null) return refused;
  if (error instanceof TranscribeError) return NextResponse.json({ error: error.message, kind: error.kind }, { status: STATUS[error.kind] });
  return NextResponse.json({ error: 'Google could not transcribe the recording.', kind: 'failed' }, { status: STATUS.failed });
}
