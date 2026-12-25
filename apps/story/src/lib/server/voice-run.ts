import type { SpeechVoice } from '@/lib/narration';
import { withoutUnusedGenerated } from '@/lib/story-voice';
import type { VoiceRunState } from '@/lib/voice-run';
import { createRequestGate } from './request-gate';
import { isRateLimit, makeSceneVoice, type SceneVoiceOutcome, type VoiceRunContext, type VoiceRunScene } from './scene-voice';
import { changeVoice } from './story-voices';
import type { UsageMeter } from './usage/usage-meter';

export type { VoiceRunScene } from './scene-voice';

/**
 * Makes the voice of several scenes. The run lives in the server and not in a request, so it goes on when the page is
 * closed, and the page finds it again. Each finished scene is saved at once; a restart of the app loses only the rest.
 * The recordings it replaces are deleted when it ends, so that a page can play the old voice until it reads the new one.
 */
export const SCENES_AT_ONCE = 3;

interface Run {
  state: VoiceRunState;
  /** No new scene starts, and waits end. */
  end: () => void;
  /** Hears every new state. */
  onChange?: (state: VoiceRunState) => void;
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
  if (run === undefined) return;
  const state = change(run.state);
  runs().set(storyboardId, { ...run, state });
  run.onChange?.(state);
}

function withOutcome(state: VoiceRunState, sceneId: string, outcome: SceneVoiceOutcome): VoiceRunState {
  if (outcome.kind === 'done') return { ...state, done: [...state.done, sceneId] };
  if (outcome.kind === 'failed') return { ...state, failed: [...state.failed, { sceneId, message: outcome.message }] };
  // The first reason is the one that ended the run.
  return outcome.kind === 'ends-run' ? { ...state, message: state.message ?? outcome.message } : state;
}

/** Deletes the generated recordings no scene has. How many recordings were ever made; 0 when the voice cannot be changed, and the next run tries again. */
async function sweepUnused(storyboardId: string): Promise<number> {
  const swept = await changeVoice(storyboardId, (voice) => withoutUnusedGenerated(voice)).catch(() => null);
  return swept?.kind === 'ok' ? swept.value.recordingsMade : 0;
}

/** Null: one is under way for this storyboard. `meter`: of the request that starts it; it counts to the end of the run, also after the page is closed. */
export function startVoiceRun(
  storyboardId: string,
  scenes: readonly VoiceRunScene[],
  voice: SpeechVoice,
  meter: UsageMeter,
  onChange?: (state: VoiceRunState) => void,
): VoiceRunState | null {
  const before = voiceRunOf(storyboardId);
  if (before !== null && before.status !== 'done') return null;
  const gate = createRequestGate({ isLimit: isRateLimit, onWaiting: (isWaiting) => changeRun(storyboardId, (state) => ({ ...state, isWaiting })) });
  const end = (): void => {
    changeRun(storyboardId, (state) => (state.status === 'running' ? { ...state, status: 'stopping' } : state));
    gate.stop();
  };
  const state: VoiceRunState = { startedAt: Date.now(), total: scenes.length, done: [], failed: [], status: 'running', isWaiting: false, message: null };
  runs().set(storyboardId, { state, end, onChange });

  // First in the queue of the voice, so before this run adds a recording: what a crash left goes.
  const run: VoiceRunContext = { storyboardId, voice, gate, meter, madeBefore: sweepUnused(storyboardId) };
  // Shared by the workers: each takes the next scene of the script.
  const waiting = scenes.values();
  const work = async (): Promise<void> => {
    while (voiceRunOf(storyboardId)?.status === 'running') {
      const next = waiting.next();
      if (next.done === true) return;
      const outcome = await makeSceneVoice(run, next.value);
      changeRun(storyboardId, (now) => withOutcome(now, next.value.id, outcome));
      if (outcome.kind === 'ends-run') end();
    }
  };
  void Promise.allSettled([run.madeBefore, ...Array.from({ length: SCENES_AT_ONCE }, work)])
    .then(() => sweepUnused(storyboardId))
    .then(() => changeRun(storyboardId, (now) => ({ ...now, status: 'done' })));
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
