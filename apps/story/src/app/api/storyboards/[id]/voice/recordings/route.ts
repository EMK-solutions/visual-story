import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { addRecording } from '@/lib/server/story-voices';
import { badVoiceId, noStoryboard, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { MAX_RECORDINGS, ownRecordingSchema, type OwnRecording } from '@/lib/story-voice';
import { MAX_RECORDING_SECONDS, readVoiceWav, tooLongReason, wavBytes } from '@/lib/wav';

const MAX_SOUND_BYTES = wavBytes(MAX_RECORDING_SECONDS);
/** Room for the form and what it says about the recording. */
const MAX_FORM_BYTES = MAX_SOUND_BYTES + 64 * 1024;
const TOO_LONG = tooLongReason(MAX_RECORDING_SECONDS);

function parseRecording(value: FormDataEntryValue | null): OwnRecording | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = ownRecordingSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

async function store(id: string, recording: OwnRecording, sound: Uint8Array): Promise<NextResponse> {
  const result = await addRecording(id, recording, sound);
  if (result.kind === 'ok') return NextResponse.json(result.value, { status: 201 });
  if (result.kind === 'missing') return noStoryboard();
  if (result.kind === 'full') return voiceError(`This storyboard has ${MAX_RECORDINGS} recordings, the most it can keep. Delete some first.`, 409);
  return voiceError('The recording is not valid.', 400);
}

/** POST a form with `sound` (the WAV) and `recording` (JSON, what is known about it). Answers 201 `{ voice, recordingId }`. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_FORM_BYTES) return voiceError(TOO_LONG, 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get('sound');
  const recording = parseRecording(form?.get('recording') ?? null);
  if (!(file instanceof Blob) || recording === null) return voiceError('Send a sound and what it is.', 400);
  if (file.size > MAX_SOUND_BYTES) return voiceError(TOO_LONG, 413);
  try {
    const sound = new Uint8Array(await file.arrayBuffer());
    const read = readVoiceWav(sound, MAX_RECORDING_SECONDS);
    if (!read.ok) return voiceError(read.reason, read.reason === TOO_LONG ? 413 : 400);
    return await store(id, recording, sound);
  } catch {
    return voiceFailure('The recording could not be saved.');
  }
}
