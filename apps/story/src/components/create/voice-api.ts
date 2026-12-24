import { transcriptSchema, type JoinedVoice } from '@visual-flow/story-core';
import { z } from 'zod';
import { json } from '@/components/lab/lab-api';
import { storyVoiceSchema, type SceneVoiceChanges, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import { voiceRunSchema, type VoiceRunAsk, type VoiceRunState } from '@/lib/voice-run';
import { NO_CONNECTION_READ, getOrThrow, pathOf } from './studio-api';

/** Browser calls to `/api/storyboards/<id>/voice`. Every answer is checked; every failure is an `Error` with a sentence to show. */

const VOICE_NOT_READ = 'The voice could not be read.';
const RUN_NOT_READ = 'How far the voice is could not be read.';
const SOUND_NOT_READ = 'The sound of the voice could not be read.';

const viewSchema: z.ZodType<VoiceView> = z.object({ voice: storyVoiceSchema, transcripts: z.record(z.string(), transcriptSchema) });
const voiceSchema = z.object({ voice: storyVoiceSchema });
const startedSchema = z.object({ run: voiceRunSchema });
const runSchema = z.object({ run: voiceRunSchema.nullable() });

const voicePath = (storyboardId: string): string => `${pathOf(storyboardId)}/voice`;

/** The checked answer; throws the route's sentence, or `notRead` for an answer that is something else. */
async function answerOf<T>(response: Response, schema: z.ZodType<T>, notRead: string): Promise<T> {
  const answer = schema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error(notRead);
  return answer.data;
}

async function send(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      cache: 'no-store',
      signal,
    });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
}

export async function fetchVoice(storyboardId: string): Promise<VoiceView> {
  return answerOf(await getOrThrow(voicePath(storyboardId)), viewSchema, VOICE_NOT_READ);
}

/** Other parts for some scenes: the voice after it. */
export async function changeSceneVoices(storyboardId: string, scenes: SceneVoiceChanges): Promise<StoryVoice> {
  return (await answerOf(await send(voicePath(storyboardId), 'PATCH', { scenes }), voiceSchema, VOICE_NOT_READ)).voice;
}

/** Another tab was first: it makes a voice now, or it has changed the voice since this page read it. */
export class VoiceRunTaken extends Error {}
const TAKEN_STATUS = 409;

/** Starts to make the voice of these scenes; the answer comes at once. Throws `VoiceRunTaken` when another tab was first. */
export async function startVoice(storyboardId: string, ask: VoiceRunAsk): Promise<VoiceRunState> {
  const response = await send(`${voicePath(storyboardId)}/generate`, 'POST', ask);
  const isTaken = response.status === TAKEN_STATUS;
  try {
    return (await answerOf(response, startedSchema, RUN_NOT_READ)).run;
  } catch (error) {
    throw isTaken && error instanceof Error ? new VoiceRunTaken(error.message) : error;
  }
}

/** The last run since the app started; null: none. */
export async function fetchVoiceRun(storyboardId: string): Promise<VoiceRunState | null> {
  return (await answerOf(await getOrThrow(`${voicePath(storyboardId)}/generate`), runSchema, RUN_NOT_READ)).run;
}

/** Asks the run to stop: the scenes under way are finished. */
export async function stopVoice(storyboardId: string): Promise<VoiceRunState | null> {
  return (await answerOf(await send(`${voicePath(storyboardId)}/generate`, 'DELETE'), runSchema, RUN_NOT_READ)).run;
}

/** The WAV of a joined voice. A call that was aborted fails too: who aborts drops the answer. */
export async function fetchJoinedSound(storyboardId: string, { runs, transcript }: Pick<JoinedVoice, 'runs' | 'transcript'>, signal?: AbortSignal): Promise<Blob> {
  const response = await send(`${voicePath(storyboardId)}/joined`, 'POST', { runs, durationSeconds: transcript.durationSeconds }, signal);
  if (!response.ok) await json<unknown>(response);
  return response.blob().catch(() => {
    throw new Error(SOUND_NOT_READ);
  });
}
