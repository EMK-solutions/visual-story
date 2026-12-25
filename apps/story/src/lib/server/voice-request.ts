import { NextResponse } from 'next/server';
import { storiesInDatabase } from './story-store';
import { RECORDING_ID } from '@/lib/story-voice';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';

/** The answers the routes of a storyboard's voice share. */

export const voiceError = (error: string, status: number): NextResponse => NextResponse.json({ error }, { status });

export const noStoryboard = (): NextResponse => voiceError('No such storyboard.', 404);
export const noRecording = (): NextResponse => voiceError('No such recording.', 404);

/** A thrown error: `what` could not be done. No details, they may hold paths. */
export const voiceFailure = (what: string): NextResponse => voiceError(`${what} Nothing was changed.`, 500);

/** The 400 answer for a bad storyboard or recording id, or null when both are fine. */
export function badVoiceId(id: string, recordingId?: string): NextResponse | null {
  if (!STORYBOARD_ID.test(id)) return voiceError('Not a storyboard id.', 400);
  return recordingId === undefined || RECORDING_ID.test(recordingId) ? null : voiceError('Not a recording id.', 400);
}

const PIECE_BYTES = 256 * 1024;

/** The bytes one piece after the other. */
function piecesOf(sound: Uint8Array): ReadableStream<Uint8Array> {
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= sound.byteLength) return controller.close();
      controller.enqueue(sound.slice(at, (at += PIECE_BYTES)));
    },
  });
}

/** A WAV as the answer. A hosted server answers at most 4.5 MB at once, and more only as a stream. */
export const soundAnswer = (sound: Uint8Array): NextResponse =>
  storiesInDatabase()
    ? new NextResponse(piecesOf(sound), { headers: { 'content-type': 'audio/wav' } })
    : new NextResponse(sound as BodyInit, { headers: { 'content-type': 'audio/wav', 'content-length': String(sound.byteLength) } });
