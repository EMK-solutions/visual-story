import type { SpeechVoice } from '@/lib/narration';
import { voiceRunSchema, type VoiceRunState } from '@/lib/voice-run';
import { failOn, storyOwner, storyRowId, withStoryOwner, type StoryOwner } from './story-store';
import type { UsageMeter } from './usage/usage-meter';
import { startVoiceRun, stopVoiceRun, type VoiceRunScene } from './voice-run';

/**
 * A voice run on a hosted site (ADR-023). It works in the server that got the request, and the page may ask another one.
 * So the run writes how far it is into the database every few seconds, and reads there whether it is to stop.
 */
const BEAT_MS = 3_000;
/** A run that is silent for longer has died with its server. */
const SILENT_MS = 30_000;
/** No new scene starts after this. A server ends after 300 seconds (`maxDuration`), and the scenes under way need the rest. */
const LAST_START_MS = 180_000;

const DIED = 'The voice stopped before all scenes were done. Make it again for the scenes that are left.';
const OUT_OF_TIME = 'There was no time for all scenes. Make the voice again for the scenes that are left.';

const UNIQUE_VIOLATION = '23505';

interface RunRow {
  state: unknown;
  is_running: boolean;
  updated_at: string;
}

const table = ({ client }: StoryOwner) => client.from('story_voice_runs');

/** Takes the place of the run of this story; false while another one is alive there. */
async function claim(owner: StoryOwner, rowId: string, state: VoiceRunState): Promise<boolean> {
  const first = await table(owner).insert({ story_id: rowId, state, is_running: true });
  if (first.error === null) return true;
  if (first.error.code !== UNIQUE_VIOLATION) failOn(first.error, 'the voice run was not started');
  const silentSince = new Date(Date.now() - SILENT_MS).toISOString();
  const { data, error } = await table(owner)
    .update({ state, is_running: true, stop_requested: false })
    .eq('story_id', rowId)
    .or(`is_running.eq.false,updated_at.lt.${silentSince}`)
    .select('story_id');
  failOn(error, 'the voice run was not started');
  return data?.length === 1;
}

/**
 * Writes the state; whether the run must stop: somebody asked for it, or its place is closed to it. That is so when the
 * person has logged out: no scene could be saved any more. A write that fails is made up for by the next one.
 */
async function report(owner: StoryOwner, rowId: string, state: VoiceRunState): Promise<boolean> {
  const { data } = await table(owner).update({ state, is_running: state.status !== 'done' }).eq('story_id', rowId).select('stop_requested').returns<{ stop_requested: boolean }[]>();
  if (data === null) return false;
  return data.length === 0 || data[0].stop_requested;
}

const isAllTried = ({ total, done, failed }: VoiceRunState): boolean => done.length + failed.length >= total;

/** Follows a run until it is done, and has written that. */
async function follow(owner: StoryOwner, rowId: string, storyboardId: string, now: () => VoiceRunState, ended: Promise<void>): Promise<void> {
  const lastStart = Date.now() + LAST_START_MS;
  let isLate = false;
  while (now().status !== 'done') {
    const isStopped = await report(owner, rowId, now()).catch(() => false);
    if (!isLate && Date.now() > lastStart) isLate = !isAllTried(now());
    if (isStopped || isLate) stopVoiceRun(storyboardId);
    await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, BEAT_MS))]);
  }
  const last = now();
  await report(owner, rowId, isLate && !isAllTried(last) ? { ...last, message: last.message ?? OUT_OF_TIME } : last);
}

/** The state of the run that starts, and a promise for its end; null when one is under way. The server must live until that end. */
export async function startHostedVoiceRun(storyboardId: string, scenes: readonly VoiceRunScene[], voice: SpeechVoice, meter: UsageMeter): Promise<{ run: VoiceRunState; ended: Promise<void> } | null> {
  const owner = await storyOwner();
  const rowId = await storyRowId(owner, storyboardId);
  if (rowId === null) return null;
  const first: VoiceRunState = { startedAt: Date.now(), total: scenes.length, done: [], failed: [], status: 'running', isWaiting: false, message: null };
  if (!(await claim(owner, rowId, first))) return null;
  let state = first;
  let end = (): void => undefined;
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });
  const started = withStoryOwner(owner, () =>
    startVoiceRun(storyboardId, scenes, voice, meter, (next) => {
      state = next;
      if (next.status === 'done') end();
    }),
  );
  if (started === null) return null;
  return { run: started, ended: follow(owner, rowId, storyboardId, () => state, ended).catch(() => undefined) };
}

/** The last run of this story, also one of another server; null: none. */
export async function hostedVoiceRunOf(storyboardId: string): Promise<VoiceRunState | null> {
  const owner = await storyOwner();
  const rowId = await storyRowId(owner, storyboardId);
  if (rowId === null) return null;
  const { data, error } = await table(owner).select('state, is_running, updated_at').eq('story_id', rowId).maybeSingle<RunRow>();
  failOn(error, 'the voice run was not read');
  if (data === null) return null;
  const state = voiceRunSchema.parse(data.state);
  const isDead = data.is_running && Date.now() - Date.parse(data.updated_at) > SILENT_MS;
  return isDead ? { ...state, status: 'done', isWaiting: false, message: state.message ?? DIED } : state;
}

/** Asks the run to stop, in whatever server it is. */
export async function stopHostedVoiceRun(storyboardId: string): Promise<VoiceRunState | null> {
  const state = await hostedVoiceRunOf(storyboardId);
  if (state === null || state.status === 'done') return state;
  const owner = await storyOwner();
  const rowId = await storyRowId(owner, storyboardId);
  if (rowId === null) return null;
  const { error } = await table(owner).update({ stop_requested: true }).eq('story_id', rowId);
  failOn(error, 'the voice run was not stopped');
  return { ...state, status: 'stopping' };
}
