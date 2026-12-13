import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { SCRIPT_NAME, deleteVoice, readVoiceRecord, readVoiceSound, writeVoiceSound } from '@/lib/server/scripts-store';
import { MAX_VOICE_BYTES, readVoiceWav } from '@/lib/wav';

const TOO_LONG = 'The recording is longer than 5 minutes.';

function nameOf(request: NextRequest): string | null {
  const name = request.nextUrl.searchParams.get('name');
  return name !== null && SCRIPT_NAME.test(name) ? name : null;
}

const badName = () => NextResponse.json({ error: 'Name must be kebab-case' }, { status: 400 });

/** GET `?name=`: `{ name, hasSound, record }`; with `part=sound` the WAV itself. */
export async function GET(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  const sound = await readVoiceSound(name);
  if (request.nextUrl.searchParams.get('part') === 'sound') {
    if (sound === null) return NextResponse.json({ error: 'There is no recording for this story.' }, { status: 404 });
    return new NextResponse(sound as BodyInit, { headers: { 'content-type': 'audio/wav', 'content-length': String(sound.byteLength) } });
  }
  return NextResponse.json({ name, hasSound: sound !== null, record: await readVoiceRecord(name) });
}

/** PUT `?name=`: the body is the WAV. It is checked, then saved; answers `{ name, durationSeconds }`. */
export async function PUT(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const name = nameOf(request);
  if (name === null) return badName();
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_VOICE_BYTES) return NextResponse.json({ error: TOO_LONG }, { status: 413 });
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_VOICE_BYTES) return NextResponse.json({ error: TOO_LONG }, { status: 413 });
  const read = readVoiceWav(bytes);
  if (!read.ok) return NextResponse.json({ error: read.reason }, { status: read.reason === TOO_LONG ? 413 : 400 });
  await writeVoiceSound(name, bytes);
  return NextResponse.json({ name, durationSeconds: read.sound.durationSeconds });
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
