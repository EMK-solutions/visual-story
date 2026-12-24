import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { MAX_ORIGINAL_BYTES, saveOriginal } from '@/lib/server/story-voices';
import { ORIGINAL_EXTENSIONS, RECORDING_ID, type OriginalExtension } from '@/lib/story-voice';
import { STORYBOARD_ID } from '@/lib/storyboard-doc';

const TOO_LARGE = 'The file is larger than 4 GB.';
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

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
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id, recordingId } = await params;
  if (!STORYBOARD_ID.test(id)) return fail('Not a storyboard id.', 400);
  if (!RECORDING_ID.test(recordingId)) return fail('Not a recording id.', 400);
  const extension = extensionOf(request);
  if (extension === undefined) return fail(`Send a file of one of these types: ${ORIGINAL_EXTENSIONS.join(', ')}.`, 400);
  const declared = request.headers.get('content-length');
  if (request.body === null || declared === '0') return fail('Send the file.', 400);
  if (Number(declared) > MAX_ORIGINAL_BYTES) return fail(TOO_LARGE, 413);
  try {
    const result = await saveOriginal(id, recordingId, extension, piecesOf(request.body));
    if (result.kind === 'ok') return NextResponse.json({ voice: result.value });
    if (result.kind === 'missing') return fail('No such recording.', 404);
    if (result.kind === 'too-large') return fail(TOO_LARGE, 413);
    return fail('This recording cannot have an original file.', 409);
  } catch {
    return fail('The file could not be saved. Nothing was changed.', 500);
  }
}
