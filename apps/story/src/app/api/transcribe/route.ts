import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { SCRIPT_NAME, readVoiceSound, writeVoiceRecord } from '@/lib/server/scripts-store';
import { TranscribeError, transcribeWav, type TranscribeErrorKind } from '@/lib/server/transcribe';
import type { VoiceRecord } from '@/lib/voice-record';

const MAX_LINES = 500;
const MAX_LINE_CHARS = 2_000;

const body = z.object({
  name: z.string().regex(SCRIPT_NAME),
  lines: z.array(z.string().max(MAX_LINE_CHARS)).max(MAX_LINES),
});

const STATUS: Record<TranscribeErrorKind, number> = {
  'no-key': 401,
  'bad-sound': 400,
  'no-speech': 422,
  'rate-limit': 429,
  timeout: 504,
  unreachable: 502,
  'bad-reply': 502,
  failed: 502,
};

/** POST `{ name, lines }`: transcribes the saved recording, saves the record and answers `{ record }`. */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send a story name and its lines.' }, { status: 400 });
  const { name, lines } = parsed.data;
  const sound = await readVoiceSound(name);
  if (sound === null) return NextResponse.json({ error: 'There is no recording for this story.' }, { status: 404 });
  try {
    const { service, transcript } = await transcribeWav(sound);
    const record: VoiceRecord = { service, lines, transcript };
    await writeVoiceRecord(name, record);
    return NextResponse.json({ record });
  } catch (error) {
    if (error instanceof TranscribeError) {
      return NextResponse.json({ error: error.message, kind: error.kind }, { status: STATUS[error.kind] });
    }
    return NextResponse.json({ error: 'Google could not transcribe the recording.', kind: 'failed' }, { status: STATUS.failed });
  }
}
