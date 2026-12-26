import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { UPLOAD_ID, takeUpload } from '@/lib/server/sound-upload';
import { refusedStudio, storiesInDatabase } from '@/lib/server/story-store';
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

const uploadedSchema = z.strictObject({ recording: ownRecordingSchema, uploadId: z.string().regex(UPLOAD_ID) });

/** Checks a sound and keeps it. */
async function checkAndStore(id: string, recording: OwnRecording, sound: Uint8Array): Promise<NextResponse> {
  const read = readVoiceWav(sound, MAX_RECORDING_SECONDS);
  if (!read.ok) return voiceError(read.reason, read.reason === TOO_LONG ? 413 : 400);
  return store(id, recording, sound);
}

/** A sound that the page has sent to the storage before (`upload/route.ts`). */
async function storeUploaded(id: string, request: NextRequest): Promise<NextResponse> {
  const parsed = uploadedSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return voiceError('Send a sound and what it is.', 400);
  try {
    const sound = await takeUpload(id, parsed.data.uploadId);
    return sound === null ? voiceError('The sound did not arrive. Try again.', 400) : await checkAndStore(id, parsed.data.recording, sound);
  } catch {
    return voiceFailure('The recording could not be saved.');
  }
}

/** POST a form with `sound` (the WAV) and `recording` (JSON, what is known about it). Or, on a hosted site, `{ recording, uploadId }`. Answers 201 `{ voice, recordingId }`. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  if (storiesInDatabase() && request.headers.get('content-type')?.startsWith('application/json') === true) return storeUploaded(id, request);
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_FORM_BYTES) return voiceError(TOO_LONG, 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get('sound');
  const recording = parseRecording(form?.get('recording') ?? null);
  if (!(file instanceof Blob) || recording === null) return voiceError('Send a sound and what it is.', 400);
  if (file.size > MAX_SOUND_BYTES) return voiceError(TOO_LONG, 413);
  try {
    return await checkAndStore(id, recording, new Uint8Array(await file.arrayBuffer()));
  } catch {
    return voiceFailure('The recording could not be saved.');
  }
}
