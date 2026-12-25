import { transcriptSchema, type JoinedVoice } from '@visual-flow/story-core';
import { z } from 'zod';
import { json } from '@/components/lab/lab-api';
import type { OriginalFile, SavableSound } from '@/components/voice/file-sound';
import { RECORDING_ID, storyVoiceSchema, type SceneVoiceChanges, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import { voiceRunSchema, type VoiceRunAsk, type VoiceRunState } from '@/lib/voice-run';
import { NO_CONNECTION_READ, getOrThrow, pathOf } from './studio-api';

/** Browser calls to `/api/storyboards/<id>/voice`. Every answer is checked; every failure is an `Error` with a sentence to show. */

const VOICE_NOT_READ = 'The voice could not be read.';
const RUN_NOT_READ = 'How far the voice is could not be read.';
const RECORDING_NOT_READ = 'The answer could not be read. Reload the page to see whether the recording was saved.';
const WORDS_NOT_READ = 'The words of the recording could not be read.';
const SOUND_NOT_READ = 'The sound of the voice could not be read.';

const viewSchema: z.ZodType<VoiceView> = z.object({ voice: storyVoiceSchema, transcripts: z.record(z.string(), transcriptSchema) });
const voiceSchema = z.object({ voice: storyVoiceSchema });
const addedSchema = z.object({ recordingId: z.string().regex(RECORDING_ID) });
const uploadSchema = z.object({ uploadId: z.string(), url: z.url() });
const wordsSchema = z.object({ transcript: transcriptSchema });
const startedSchema = z.object({ run: voiceRunSchema });
const runSchema = z.object({ run: voiceRunSchema.nullable() });

const voicePath = (storyboardId: string): string => `${pathOf(storyboardId)}/voice`;
const recordingPath = (storyboardId: string, recordingId: string): string => `${voicePath(storyboardId)}/recordings/${encodeURIComponent(recordingId)}`;

/** The checked answer; throws the route's sentence, or `notRead` for an answer that is something else. */
async function answerOf<T>(response: Response, schema: z.ZodType<T>, notRead: string): Promise<T> {
  const answer = schema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error(notRead);
  return answer.data;
}

/** A form or a file goes as it is, and the browser names its type; everything else as JSON. */
function bodyOf(body: unknown): Pick<RequestInit, 'headers' | 'body'> {
  if (body === undefined) return {};
  if (body instanceof FormData || body instanceof Blob) return { body };
  return { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

async function send(url: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      ...bodyOf(body),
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

/** The author's recordings in this order: the voice after it. */
export async function orderRecordings(storyboardId: string, order: readonly string[]): Promise<StoryVoice> {
  return (await answerOf(await send(voicePath(storyboardId), 'PATCH', { order }), voiceSchema, VOICE_NOT_READ)).voice;
}

/** A hosted site: a sound goes straight to the storage, because the server takes no large requests, and the file it came from is not kept. */
const isHosted = (): boolean => process.env.NODE_ENV === 'production';
export const keepsOriginals = (): boolean => !isHosted();

/** Sends the sound to the storage: the name under which the server finds it. */
async function uploadSound(storyboardId: string, wav: Blob): Promise<string> {
  const { uploadId, url } = await answerOf(await send(`${voicePath(storyboardId)}/recordings/upload`, 'POST'), uploadSchema, RECORDING_NOT_READ);
  const form = new FormData();
  form.set('', new Blob([wav], { type: 'audio/wav' }));
  if (!(await send(url, 'PUT', form)).ok) throw new Error('The sound could not be sent. Try again.');
  return uploadId;
}

/** Saves a sound as a recording of its own, without words: the recording's id. */
export async function addOwnRecording(storyboardId: string, { wav, recording }: Pick<SavableSound, 'wav' | 'recording'>): Promise<string> {
  if (isHosted()) {
    const uploadId = await uploadSound(storyboardId, wav);
    return (await answerOf(await send(`${voicePath(storyboardId)}/recordings`, 'POST', { recording, uploadId }), addedSchema, RECORDING_NOT_READ)).recordingId;
  }
  const form = new FormData();
  form.set('sound', wav);
  form.set('recording', JSON.stringify(recording));
  return (await answerOf(await send(`${voicePath(storyboardId)}/recordings`, 'POST', form), addedSchema, RECORDING_NOT_READ)).recordingId;
}

/** Has the words of a recording found and saved. Words that are there already cost nothing. */
export async function findRecordingWords(storyboardId: string, recordingId: string): Promise<void> {
  await answerOf(await send(`${recordingPath(storyboardId, recordingId)}/transcribe`, 'POST'), wordsSchema, WORDS_NOT_READ);
}

/** Keeps the file a recording was made from. */
export async function keepOriginal(storyboardId: string, recordingId: string, { blob, extension }: OriginalFile): Promise<void> {
  await answerOf(await send(`${recordingPath(storyboardId, recordingId)}/original?extension=${extension}`, 'PUT', blob), voiceSchema, VOICE_NOT_READ);
}

/** Deletes a recording with its files and its parts; one that is gone already is no failure. */
export async function deleteRecording(storyboardId: string, recordingId: string): Promise<void> {
  await answerOf(await send(recordingPath(storyboardId, recordingId), 'DELETE'), voiceSchema, VOICE_NOT_READ);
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
