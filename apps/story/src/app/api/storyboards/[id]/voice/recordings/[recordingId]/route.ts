import { NextResponse, type NextRequest } from 'next/server';
import { devOnly } from '@/lib/server/dev-only';
import { changeVoice, readRecordingSound } from '@/lib/server/story-voices';
import { badVoiceId, noRecording, noStoryboard, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { withoutRecording } from '@/lib/story-voice';

type Context = { params: Promise<{ id: string; recordingId: string }> };

/** GET: the WAV of a recording. */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id, recordingId } = await params;
  const bad = badVoiceId(id, recordingId);
  if (bad) return bad;
  try {
    const sound = await readRecordingSound(id, recordingId);
    if (sound === null) return noRecording();
    return new NextResponse(sound as BodyInit, { headers: { 'content-type': 'audio/wav', 'content-length': String(sound.byteLength) } });
  } catch {
    return voiceFailure('The recording could not be read.');
  }
}

/** DELETE: the recording goes, with its parts and files. Answers `{ voice }`, also when it was gone already. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  const blocked = devOnly();
  if (blocked) return blocked;
  const { id, recordingId } = await params;
  const bad = badVoiceId(id, recordingId);
  if (bad) return bad;
  try {
    const result = await changeVoice(id, (voice) => withoutRecording(voice, recordingId));
    if (result.kind === 'ok') return NextResponse.json({ voice: result.value });
    if (result.kind === 'missing') return noStoryboard();
    return voiceError('The recording could not be deleted.', 409);
  } catch {
    return voiceFailure('The recording could not be deleted.');
  }
}
