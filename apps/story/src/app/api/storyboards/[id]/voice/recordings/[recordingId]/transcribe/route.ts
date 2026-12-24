import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { readRecordingSound, readRecordingWords, saveRecordingWords } from '@/lib/server/story-voices';
import { transcribeWav, type TranscribeResult } from '@/lib/server/transcribe';
import { transcribeFailure } from '@/lib/server/transcribe/failure';
import { badVoiceId, noRecording, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { MAX_RECORDING_SECONDS } from '@/lib/wav';

type Context = { params: Promise<{ id: string; recordingId: string }> };

const SAVE_ERROR = 'The words could not be saved.';

/** Outside the queue of the voice: the service takes long. */
async function transcribe(id: string, recordingId: string, sound: Uint8Array): Promise<NextResponse> {
  let words: TranscribeResult;
  try {
    words = await transcribeWav(sound, MAX_RECORDING_SECONDS);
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

/**
 * POST: the words of a recording (`{ transcript }`). Saved words are answered without asking the service again.
 * They are kept whole, also for a generated voice that goes on after its script.
 */
export async function POST(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id, recordingId } = await params;
  const bad = badVoiceId(id, recordingId);
  if (bad) return bad;
  try {
    const saved = await readRecordingWords(id, recordingId);
    if (saved !== null) return NextResponse.json({ transcript: saved.transcript });
    const sound = await readRecordingSound(id, recordingId);
    return sound === null ? noRecording() : await transcribe(id, recordingId, sound);
  } catch {
    return voiceFailure('The recording could not be read.');
  }
}
