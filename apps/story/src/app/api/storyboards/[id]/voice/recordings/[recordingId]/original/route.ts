import { NextResponse, type NextRequest } from 'next/server';
import { refusedWithoutAccount } from '@/lib/auth/server';
import { refusedStudio } from '@/lib/server/story-store';
import { saveOriginal } from '@/lib/server/story-voices';
import { badVoiceId, noRecording, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { MAX_ORIGINAL_BYTES, ORIGINAL_EXTENSIONS, type OriginalExtension } from '@/lib/story-voice';

const TOO_LARGE = 'The file is larger than 4 GB.';

function extensionOf(request: NextRequest): OriginalExtension | undefined {
  const sent = request.nextUrl.searchParams.get('extension');
  return ORIGINAL_EXTENSIONS.find((extension) => extension === sent);
}

/** The pieces of a body as they arrive; the types of the DOM do not know that a stream can be iterated. A reader that stops early ends the upload. */
async function* piecesOf(body: ReadableStream<Uint8Array>): AsyncGenerator<Uint8Array> {
  const reader = body.getReader();
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) yield next.value;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** PUT `?extension=mov` with the file itself as the body: keeps the file a recording was made from. It is never held in memory as a whole. Answers `{ voice }`. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string; recordingId: string }> }) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  // `proxy.ts` leaves this route out, because of the size of the file.
  const refused = await refusedWithoutAccount();
  if (refused) return refused;
  const { id, recordingId } = await params;
  const bad = badVoiceId(id, recordingId);
  if (bad) return bad;
  const extension = extensionOf(request);
  if (extension === undefined) return voiceError(`Send a file of one of these types: ${ORIGINAL_EXTENSIONS.join(', ')}.`, 400);
  const declared = request.headers.get('content-length');
  if (request.body === null || declared === '0') return voiceError('Send the file.', 400);
  if (Number(declared) > MAX_ORIGINAL_BYTES) return voiceError(TOO_LARGE, 413);
  try {
    const result = await saveOriginal(id, recordingId, extension, piecesOf(request.body));
    if (result.kind === 'ok') return NextResponse.json({ voice: result.value });
    if (result.kind === 'missing') return noRecording();
    if (result.kind === 'too-large') return voiceError(TOO_LARGE, 413);
    return voiceError('This recording cannot have an original file.', 409);
  } catch {
    return voiceFailure('The file could not be saved.');
  }
}
