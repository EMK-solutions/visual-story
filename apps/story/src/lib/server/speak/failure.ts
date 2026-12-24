import { NextResponse } from 'next/server';
import { usageFailure } from '../usage/usage-meter';
import { SpeakError, type SpeakErrorKind } from './types';

const STATUS: Record<SpeakErrorKind, number> = {
  'no-key': 401,
  'rate-limit': 429,
  timeout: 504,
  unreachable: 502,
  'bad-reply': 502,
  failed: 502,
};

/** The answer of a route when a voice could not be made, or the credits do not allow it. Says nothing about an error that is not the service's. */
export function speechFailure(error: unknown): NextResponse {
  const refused = usageFailure(error);
  if (refused !== null) return refused;
  if (error instanceof SpeakError) return NextResponse.json({ error: error.message, kind: error.kind }, { status: STATUS[error.kind] });
  return NextResponse.json({ error: 'Google could not make the voice.', kind: 'failed' }, { status: STATUS.failed });
}
