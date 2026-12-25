import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { MAX_JOINED_SECONDS, joinSound, joinedSoundSchema } from '@/lib/server/joined-sound';
import { readRecordingSound } from '@/lib/server/story-voices';
import { badVoiceId, soundAnswer, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { MAX_RECORDING_SECONDS, readVoiceWav } from '@/lib/wav';

/** Seconds. The most the free plan of the hosting service gives; a plan that is paid allows more. */
export const maxDuration = 300;

const SECONDS_PER_MINUTE = 60;
const TOO_LONG = `The sound is longer than ${MAX_JOINED_SECONDS / SECONDS_PER_MINUTE} minutes.`;

/** The samples of a recording; null when it is not there. Throws for a file that is no voice sound any more. */
async function samplesOf(id: string, recordingId: string): Promise<Int16Array | null> {
  const bytes = await readRecordingSound(id, recordingId);
  if (bytes === null) return null;
  const read = readVoiceWav(bytes, MAX_RECORDING_SECONDS);
  if (!read.ok) throw new Error(read.reason);
  return read.sound.samples;
}

/** POST `{ runs, durationSeconds }` as `joinVoice` gives them: the WAV of these runs. Nothing is stored. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  const parsed = joinedSoundSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return voiceError('The parts of the sound are not valid.', 400);
  const { runs, durationSeconds } = parsed.data;
  if (durationSeconds > MAX_JOINED_SECONDS) return voiceError(TOO_LONG, 413);
  try {
    const sound = await joinSound(runs, durationSeconds, (recordingId) => samplesOf(id, recordingId));
    if (sound === null) return voiceError('A recording of this sound is not there.', 404);
    return soundAnswer(sound);
  } catch {
    return voiceFailure('The sound could not be joined.');
  }
}
