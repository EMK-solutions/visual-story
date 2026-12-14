import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { SCRIPT_NAME, deleteVoice, readVoiceOrigin, readVoiceRecord, readVoiceSound, updateVoiceLines, writeVoiceSound } from '@/lib/server/scripts-store';
import { unreadableVoice } from '@/lib/server/unreadable-voice';
import { MAX_VOICE_BYTES, readVoiceWav } from '@/lib/wav';
import { z } from 'zod';

const MAX_LINES = 500;
const MAX_LINE_CHARS = 2_000;
/** Room for the lines and the form around the sound. */
const MAX_FORM_BYTES = MAX_VOICE_BYTES + 4 * MAX_LINES * MAX_LINE_CHARS;
const linesSchema = z.array(z.string().max(MAX_LINE_CHARS)).max(MAX_LINES);
const patchSchema = z.object({ lines: linesSchema });

const TOO_LONG = 'The recording is longer than 5 minutes.';

function nameOf(request: NextRequest): string | null {
  const name = request.nextUrl.searchParams.get('name');
  return name !== null && SCRIPT_NAME.test(name) ? name : null;
}

function parseLines(value: FormDataEntryValue | null): string[] | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = linesSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const badName = () => NextResponse.json({ error: 'Name must be kebab-case' }, { status: 400 });

/** GET `?name=`: `{ name, hasSound, record, origin }`; with `part=sound` the WAV itself. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  const sound = await readVoiceSound(name).catch(() => undefined);
  if (sound === undefined) return unreadableVoice();
  if (request.nextUrl.searchParams.get('part') === 'sound') {
    if (sound === null) return NextResponse.json({ error: 'There is no recording for this story.' }, { status: 404 });
    return new NextResponse(sound as BodyInit, { headers: { 'content-type': 'audio/wav', 'content-length': String(sound.byteLength) } });
  }
  if (sound === null) return NextResponse.json({ name, hasSound: false, record: null });
  return NextResponse.json({ name, hasSound: true, record: await readVoiceRecord(name), origin: await readVoiceOrigin(name) });
}

/** PUT `?name=`: a form with `sound` (the WAV) and `lines` (JSON, the lines that were read). Answers `{ name, durationSeconds }`. */
export async function PUT(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_FORM_BYTES) return NextResponse.json({ error: TOO_LONG }, { status: 413 });
  const form = await request.formData().catch(() => null);
  const file = form?.get('sound');
  const lines = parseLines(form?.get('lines') ?? null);
  if (!(file instanceof Blob) || lines === null) return NextResponse.json({ error: `Send a recording and its lines (at most ${MAX_LINES}, each up to ${MAX_LINE_CHARS} characters).` }, { status: 400 });
  if (file.size > MAX_VOICE_BYTES) return NextResponse.json({ error: TOO_LONG }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const read = readVoiceWav(bytes);
  if (!read.ok) return NextResponse.json({ error: read.reason }, { status: read.reason === TOO_LONG ? 413 : 400 });
  await writeVoiceSound(name, bytes, lines);
  return NextResponse.json({ name, durationSeconds: read.sound.durationSeconds });
}

/** PATCH `?name=` with `{ lines }`: the recording now counts as made for these lines. Sound and transcript stay. Answers `{ record }`. */
export async function PATCH(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Send the lines of the story (at most ${MAX_LINES}, each up to ${MAX_LINE_CHARS} characters).` }, { status: 400 });
  try {
    const record = await updateVoiceLines(name, parsed.data.lines);
    if (record === null) return NextResponse.json({ error: 'There is no transcript for this story.' }, { status: 404 });
    return NextResponse.json({ record });
  } catch {
    return NextResponse.json({ error: 'The lines could not be saved.' }, { status: 500 });
  }
}

/** DELETE `?name=`: removes the recording and its transcript. */
export async function DELETE(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  await deleteVoice(name);
  return NextResponse.json({ name });
}
