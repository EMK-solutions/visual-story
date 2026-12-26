import { NextResponse, type NextRequest } from 'next/server';
import { refusedStudio } from '@/lib/server/story-store';
import { createQueue } from '@/lib/server/queue';
import { readRecordingSound, readRecordingWords, saveRecordingWords } from '@/lib/server/story-voices';
import { transcribeWav, type TranscribeResult } from '@/lib/server/transcribe';
import { transcribeFailure } from '@/lib/server/transcribe/failure';
import { usageMeter } from '@/lib/server/usage/request-meter';
import type { UsageMeter } from '@/lib/server/usage/usage-meter';
import { badVoiceId, noRecording, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';

/** Seconds. The most the free plan of the hosting service gives; a plan that is paid allows more. */
export const maxDuration = 300;

type Context = { params: Promise<{ id: string; recordingId: string }> };

const SAVE_ERROR = 'The words could not be saved.';

/** One request per recording at a time: a second one finds the words the first one saved, so the service is paid once. */
const inQueue = createQueue('visualstory.voice-transcriptions');

/** Outside the queue of the voice: the service takes long. */
async function transcribe(id: string, recordingId: string, sound: Uint8Array, meter: UsageMeter): Promise<NextResponse> {
  let words: TranscribeResult;
  try {
    words = await transcribeWav(sound, meter, MAX_RECORDING_SECONDS);
  } catch (error) {
    return transcribeFailure(error);
  }
  try {
    const saved = await saveRecordingWords(id, recordingId, words);
    return saved ? NextResponse.json({ transcript: words.transcript }) : voiceError('The recording was deleted while it was transcribed.', 409);
  } catch {
    return voiceFailure(SAVE_ERROR);
  }
}

/** The saved words, else those of the service. */
async function savedOrTranscribed(id: string, recordingId: string): Promise<NextResponse> {
  const saved = await readRecordingWords(id, recordingId);
  if (saved !== null) return NextResponse.json({ transcript: saved.transcript });
  const sound = await readRecordingSound(id, recordingId);
  if (sound === null) return noRecording();
  const meter = await usageMeter();
  return meter instanceof NextResponse ? meter : transcribe(id, recordingId, sound, meter);
}

/**
 * POST: the words of a recording (`{ transcript }`). Saved words are answered without asking the service again.
 * They are kept whole, also for a generated voice that goes on after its script.
 */
export async function POST(_request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id, recordingId } = await params;
  const bad = badVoiceId(id, recordingId);
  if (bad) return bad;
  try {
    return await inQueue(`${id}/${recordingId}`, () => savedOrTranscribed(id, recordingId));
  } catch {
    return voiceFailure('The recording could not be read.');
  }
}
