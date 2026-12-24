import { NextResponse } from 'next/server';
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
