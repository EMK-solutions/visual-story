import { NextResponse, after, type NextRequest } from 'next/server';
import { refusedStudio, storiesInDatabase } from '@/lib/server/story-store';
import { readVoice } from '@/lib/server/story-voices';
import { readStoryboard } from '@/lib/server/storyboards';
import { usageMeter } from '@/lib/server/usage/request-meter';
import { badVoiceId, noStoryboard, voiceError, voiceFailure } from '@/lib/server/voice-request';
import { startVoiceRun, stopVoiceRun, voiceRunOf, type VoiceRunScene } from '@/lib/server/voice-run';
import { hostedVoiceRunOf, startHostedVoiceRun, stopHostedVoiceRun } from '@/lib/server/voice-run-hosted';
import { speechPieces } from '@/lib/speech-pieces';
import { RECORDING_NAME_LIMIT, type StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { oneLine } from '@/lib/storyboard-scenes';
import { voiceRunAskSchema, type VoiceRunState } from '@/lib/voice-run';
import type { SpeechVoice } from '@/lib/narration';
import type { UsageMeter } from '@/lib/server/usage/usage-meter';

/** Seconds. The most the free plan of the hosting service gives; a plan that is paid allows more. */
export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

const nameOf = (scene: StoryboardScene, position: number): string => (oneLine(scene.title) || `Scene ${position + 1}`).slice(0, RECORDING_NAME_LIMIT);
const usesOwnVoice = ({ scenes }: StoryVoice, sceneId: string): boolean => Object.hasOwn(scenes, sceneId) && scenes[sceneId].use === 'own';

/** The asked scenes in the order of the script, without those that have no words or use the author's own voice. */
function scenesToRead(scenes: readonly StoryboardScene[], voice: StoryVoice, asked: readonly string[]): VoiceRunScene[] {
  return scenes
    .map((scene, position): VoiceRunScene => ({ id: scene.id, name: nameOf(scene, position), speech: scene.speech }))
    .filter(({ id, speech }) => asked.includes(id) && !usesOwnVoice(voice, id) && speechPieces(speech).length > 0);
}

const TAKEN = 'A voice is being made already.';

const runOf = async (id: string): Promise<VoiceRunState | null> => (storiesInDatabase() ? hostedVoiceRunOf(id) : voiceRunOf(id));

/** Null when one is under way. */
async function start(id: string, scenes: readonly VoiceRunScene[], voice: SpeechVoice, meter: UsageMeter): Promise<VoiceRunState | null> {
  if (!storiesInDatabase()) return startVoiceRun(id, scenes, voice, meter);
  const started = await startHostedVoiceRun(id, scenes, voice, meter);
  if (started === null) return null;
  // The server stays alive after the answer until the run has ended.
  after(started.ended);
  return started.run;
}

/**
 * POST `{ voice, sceneIds, recordingsMade }`: starts to make the voice of these scenes from the words on disk. Answers
 * 202 `{ run }` at once; GET says how far it is. 409 while a voice is made, and when more recordings were made than the
 * page knows: it chose the scenes by an old voice.
 */
export async function POST(request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  const parsed = voiceRunAskSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return voiceError('Send who reads, which scenes, each once, and how many recordings were made.', 400);
  try {
    const [doc, voice] = await Promise.all([readStoryboard(id), readVoice(id)]);
    if (doc === null || voice === null) return noStoryboard();
    const underWay = await runOf(id);
    if (underWay !== null && underWay.status !== 'done') return voiceError(TAKEN, 409);
    if (voice.recordingsMade !== parsed.data.recordingsMade) return voiceError('The voice was changed elsewhere. Check it here and try again.', 409);
    const scenes = scenesToRead(doc.scenes, voice, parsed.data.sceneIds);
    if (scenes.length === 0) return voiceError('None of these scenes needs a generated voice.', 400);
    const meter = await usageMeter();
    if (meter instanceof NextResponse) return meter;
    const run = await start(id, scenes, parsed.data.voice, meter);
    return run === null ? voiceError(TAKEN, 409) : NextResponse.json({ run }, { status: 202 });
  } catch {
    return voiceFailure('The voice could not be started.');
  }
}

/** GET: the last run since the app started, `{ run }`; null when there was none. */
export async function GET(_request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('read');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  try {
    return NextResponse.json({ run: await runOf(id) });
  } catch {
    return voiceFailure('How far the voice is could not be read.');
  }
}

/** DELETE: asks the run to stop. Answers `{ run }` at once; the scenes under way are finished. */
export async function DELETE(_request: NextRequest, { params }: Context) {
  const blocked = await refusedStudio('change');
  if (blocked) return blocked;
  const { id } = await params;
  const bad = badVoiceId(id);
  if (bad) return bad;
  try {
    return NextResponse.json({ run: storiesInDatabase() ? await stopHostedVoiceRun(id) : stopVoiceRun(id) });
  } catch {
    return voiceFailure('The voice could not be stopped.');
  }
}
