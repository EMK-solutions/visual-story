import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { refusedStudio } from '@/lib/server/story-store';
import { changeVoice, readVoiceView } from '@/lib/server/story-voices';
import { badVoiceId, noStoryboard, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { recordingOrderSchema, sceneVoiceChangesSchema, withRecordingOrder, withSceneChanges } from '@/lib/story-voice';

type Context = { params: Promise<{ id: string }> };

const patchSchema = z.union([z.strictObject({ scenes: sceneVoiceChangesSchema }), z.strictObject({ order: recordingOrderSchema })]);

/** GET: the voice of a storyboard with the words of all transcribed recordings (`VoiceView`). */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  try {
    const view = await readVoiceView(id);
    return view === null ? noStoryboard() : NextResponse.json(view);
  } catch {
    return voiceFailure('The voice could not be read.');
  }
}

/** PATCH `{ scenes }`: other parts for some scenes; or `{ order }`: the author's recordings in a new order. Answers `{ voice }`; 409 when a part no longer fits a recording. */
export async function PATCH(request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return voiceError('The changes of the voice are not valid.', 400);
  try {
    const { data } = parsed;
    const result = await changeVoice(id, (voice) => ('order' in data ? withRecordingOrder(voice, data.order) : withSceneChanges(voice, data.scenes)));
    if (result.kind === 'ok') return NextResponse.json({ voice: result.value });
    if (result.kind === 'missing') return noStoryboard();
    return voiceError('The recordings have changed. Reload the page and try again.', 409);
  } catch {
    return voiceFailure('The voice could not be saved.');
  }
}
