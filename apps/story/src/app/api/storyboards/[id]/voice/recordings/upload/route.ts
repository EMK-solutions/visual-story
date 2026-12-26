import { NextResponse, type NextRequest } from 'next/server';
import { openUpload } from '@/lib/server/sound-upload';
import { refusedStudio, storiesInDatabase } from '@/lib/server/story-store';
import { badVoiceId, noStoryboard, voiceError, voiceFailure } from '@/lib/server/voice-request';

/** POST: where the page may send one sound, `{ uploadId, url }`. Only on a site that keeps sounds in the storage. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  if (!storiesInDatabase()) return voiceError('Send the sound with the recording.', 404);
  try {
    const upload = await openUpload(id);
    return upload === null ? noStoryboard() : NextResponse.json(upload, { status: 201 });
  } catch {
    return voiceFailure('The recording could not be saved.');
  }
}
