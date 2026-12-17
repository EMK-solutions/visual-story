import { splitSegments, spokenScript } from '@visual-flow/story-core';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { DEFAULT_SPEECH_VOICE, SPEECH_VOICES, scriptProblem } from '@/lib/narration';
import { devOnly } from '@/lib/server/dev-only';
import { SCRIPT_NAME, readVoiceOrigin, readVoiceSound, replaceVoiceSound, writeScript } from '@/lib/server/scripts-store';
import { SpeakError, speakText, type SpeakErrorKind } from '@/lib/server/speak';
import { unreadableVoice } from '@/lib/server/unreadable-voice';

const body = z.object({
  name: z.string().regex(SCRIPT_NAME),
  text: z.string().max(20_000),
  voice: z.enum(SPEECH_VOICES).default(DEFAULT_SPEECH_VOICE),
  /** The author agreed that their own recording is replaced. */
  replaceRecording: z.boolean().default(false),
});

const STATUS: Record<SpeakErrorKind, number> = {
  'no-key': 401,
  'rate-limit': 429,
  timeout: 504,
  unreachable: 502,
  'bad-reply': 502,
  failed: 502,
};

const OWN_RECORDING = 'This story has your own recording.';
const CHANGED = 'The voice of this story was changed meanwhile, so the new one was not saved. Make it again.';
const NOT_SAVED = 'The new voice could not be saved. Another program may be using the files of this story: close it and make the voice again.';

function speechFailure(error: unknown): NextResponse {
  if (error instanceof SpeakError) return NextResponse.json({ error: error.message, kind: error.kind }, { status: STATUS[error.kind] });
  return NextResponse.json({ error: 'Google could not make the voice.', kind: 'failed' }, { status: STATUS.failed });
}

/**
 * POST `{ name, text, voice?, replaceRecording? }`: saves the script as `<name>.narration.md`, has it read in
 * a generated voice and saves the sound. Answers `{ name, durationSeconds }`. The words come from `/api/transcribe`.
 */
export async function POST(request: NextRequest) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Send a story name and a script.' }, { status: 400 });
  const { name, text, voice, replaceRecording } = parsed.data;
  const problem = scriptProblem(text);
  if (problem !== null) return NextResponse.json({ error: problem }, { status: 400 });
  const before = await readVoiceSound(name).catch(() => undefined);
  if (before === undefined) return unreadableVoice();
  if (before !== null && !replaceRecording && (await readVoiceOrigin(name)).source !== 'generated') {
    return NextResponse.json({ error: OWN_RECORDING, kind: 'own-recording' }, { status: 409 });
  }
  // The text is safe whatever happens to the voice.
  await writeScript(name, text, 'narration');
  let spoken: Awaited<ReturnType<typeof speakText>>;
  try {
    // Scene lines (`# title`, `> what it shows`) are for the pictures, never read aloud.
    spoken = await speakText(spokenScript(text), voice);
  } catch (error) {
    return speechFailure(error);
  }
  try {
    // Speaking can take a minute. The new voice must not replace a sound that was made or changed meanwhile.
    const lines = splitSegments(text).map((segment) => segment.text);
    const isSaved = await replaceVoiceSound(name, before, spoken.wav, lines, { source: 'generated', voice });
    if (!isSaved) return NextResponse.json({ error: CHANGED, kind: 'changed' }, { status: 409 });
    return NextResponse.json({ name, durationSeconds: spoken.durationSeconds });
  } catch {
    return NextResponse.json({ error: NOT_SAVED }, { status: 500 });
  }
}
