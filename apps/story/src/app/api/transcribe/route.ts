import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { devOnly } from '@/lib/server/dev-only';
import { isSameSound } from '@/lib/server/same-sound';
import { SCRIPT_NAME, readVoiceLines, readVoiceOrigin, readVoiceSound, replaceVoiceSound, writeVoiceRecord } from '@/lib/server/scripts-store';
import { TranscribeError, transcribeWav, type TranscribeErrorKind } from '@/lib/server/transcribe';
import { endWithScript } from '@/lib/server/transcribe/script-end';
import { unreadableVoice } from '@/lib/server/unreadable-voice';
import type { VoiceRecord } from '@/lib/voice-record';

const body = z.object({ name: z.string().regex(SCRIPT_NAME) });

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

const replacedMeanwhile = () => NextResponse.json({ error: 'The recording was replaced or deleted while it was transcribed.' }, { status: 409 });

/**
 * POST `{ name }`: transcribes the saved recording, saves the record and answers `{ record }`.
 * The lines are the ones saved with the recording, not the story's lines of now.
 * A generated voice that goes on after its script is cut there; an own recording is never changed.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send a story name.' }, { status: 400 });
  const { name } = parsed.data;
  const sound = await readVoiceSound(name).catch(() => undefined);
  if (sound === undefined) return unreadableVoice();
  if (sound === null) return NextResponse.json({ error: 'There is no recording for this story.' }, { status: 404 });
  const lines = (await readVoiceLines(name)) ?? [];
  const origin = await readVoiceOrigin(name);
  try {
    const { service, transcript } = await transcribeWav(sound);
    // Transcribing can take two minutes. Words must never end up beside another recording, or beside none.
    const soundNow = await readVoiceSound(name).catch(() => undefined);
    if (soundNow === undefined) return unreadableVoice();
    if (!isSameSound(sound, soundNow)) return replacedMeanwhile();
    const ended = origin.source === 'generated' ? endWithScript(sound, transcript, lines) : null;
    if (ended === null) {
      const record: VoiceRecord = { service, lines, ...origin, transcript };
      await writeVoiceRecord(name, record);
      return NextResponse.json({ record });
    }
    const details = { service, ...origin, transcript: ended.transcript };
    if (!(await replaceVoiceSound(name, sound, ended.bytes, lines, details))) return replacedMeanwhile();
    const record: VoiceRecord = { lines, ...details };
    return NextResponse.json({ record });
  } catch (error) {
    if (error instanceof TranscribeError) {
      return NextResponse.json({ error: error.message, kind: error.kind }, { status: STATUS[error.kind] });
    }
    return NextResponse.json({ error: 'Google could not transcribe the recording.', kind: 'failed' }, { status: STATUS.failed });
  }
}
