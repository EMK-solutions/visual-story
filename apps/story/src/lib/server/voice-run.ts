import type { SpeechVoice } from '@/lib/narration';
import type { VoiceRunState } from '@/lib/voice-run';
import { createRequestGate } from './request-gate';
import { isRateLimit, makeSceneVoice, type SceneVoiceOutcome, type VoiceRunScene } from './scene-voice';

export type { VoiceRunScene } from './scene-voice';

/**
 * Makes the voice of several scenes. The run lives in the server and not in a request, so it goes on when the page is
 * closed, and the page finds it again. Each finished scene is saved at once; a restart of the app loses only the rest.
 */
export const SCENES_AT_ONCE = 3;

interface Run {
  state: VoiceRunState;
  /** No new scene starts, and waits end. */
  end: () => void;
}

const RUNS = Symbol.for('visual-flow.voice-runs');

/** By storyboard id. On `globalThis`, because every route can have its own copy of this module. */
function runs(): Map<string, Run> {
  const holder = globalThis as { [RUNS]?: Map<string, Run> };
  return (holder[RUNS] ??= new Map());
}

/** A run is only replaced by another one after it is done, so a change always finds its own. */
function changeRun(storyboardId: string, change: (state: VoiceRunState) => VoiceRunState): void {
  const run = runs().get(storyboardId);
  if (run !== undefined) runs().set(storyboardId, { ...run, state: change(run.state) });
}

function withOutcome(state: VoiceRunState, sceneId: string, outcome: SceneVoiceOutcome): VoiceRunState {
  if (outcome.kind === 'done') return { ...state, done: [...state.done, sceneId] };
  if (outcome.kind === 'failed') return { ...state, failed: [...state.failed, { sceneId, message: outcome.message }] };
  // The first reason is the one that ended the run.
  return outcome.kind === 'ends-run' ? { ...state, message: state.message ?? outcome.message } : state;
}

/** Null: one is under way for this storyboard. */
export function startVoiceRun(storyboardId: string, scenes: readonly VoiceRunScene[], voice: SpeechVoice): VoiceRunState | null {
  const before = voiceRunOf(storyboardId);
  if (before !== null && before.status !== 'done') return null;
  const gate = createRequestGate({ isLimit: isRateLimit, onWaiting: (isWaiting) => changeRun(storyboardId, (state) => ({ ...state, isWaiting })) });
  const end = (): void => {
    changeRun(storyboardId, (state) => (state.status === 'running' ? { ...state, status: 'stopping' } : state));
    gate.stop();
  };
  const state: VoiceRunState = { startedAt: Date.now(), total: scenes.length, done: [], failed: [], status: 'running', isWaiting: false, message: null };
  runs().set(storyboardId, { state, end });

  // Shared by the workers: each takes the next scene of the script.
  const waiting = scenes.values();
  const work = async (): Promise<void> => {
    while (voiceRunOf(storyboardId)?.status === 'running') {
      const next = waiting.next();
      if (next.done === true) return;
      const outcome = await makeSceneVoice(storyboardId, next.value, voice, gate);
      changeRun(storyboardId, (now) => withOutcome(now, next.value.id, outcome));
      if (outcome.kind === 'ends-run') end();
    }
  };
  void Promise.allSettled(Array.from({ length: SCENES_AT_ONCE }, work)).then(() => changeRun(storyboardId, (now) => ({ ...now, status: 'done' })));
  return state;
}

/** The last run since the app started; null: none. */
export function voiceRunOf(storyboardId: string): VoiceRunState | null {
  return runs().get(storyboardId)?.state ?? null;
}

/** Asks the run to stop. The state after the request; null: none was ever started. */
export function stopVoiceRun(storyboardId: string): VoiceRunState | null {
  const run = runs().get(storyboardId);
  if (run === undefined) return null;
  if (run.state.status !== 'done') run.end();
  return voiceRunOf(storyboardId);
}
