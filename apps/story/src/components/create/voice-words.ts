import { dollars } from '@/lib/storyboard-estimate';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { oneLine } from '@/lib/storyboard-scenes';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import type { VoiceRunState } from '@/lib/voice-run';
import { NO_WORDS, formatDuration, plural } from './scene-list';

/** What the Script step says about the voice of the scenes. Pure. */

export interface VoiceEstimate {
  seconds: number;
  costUsd: number;
}

/** '4 words differ': between the script and an own recording. */
export const differWords = (words: number): string => `${plural(words, 'word')} ${words === 1 ? 'differs' : 'differ'}`;

/** How the voice of a scene stands. `isToDo`: the author should do something about it. */
export function voiceStateWords({ hasWords, isOwn, state }: SceneVoiceRow): { text: string; isToDo: boolean } {
  if (!hasWords) return { text: NO_WORDS, isToDo: false };
  switch (state.kind) {
    case 'none':
      return { text: 'No voice yet', isToDo: false };
    case 'fits':
      return { text: isOwn ? 'My voice' : 'Generated voice', isToDo: false };
    case 'out-of-date':
      return { text: 'Voice out of date', isToDo: true };
    case 'not-transcribed':
      return { text: 'My voice, words not known yet', isToDo: false };
    case 'differs':
      return { text: differWords(state.words), isToDo: true };
  }
}

/** Some scene has a voice, so the script shows how each one stands. */
export const hasAnyVoice = (rows: readonly SceneVoiceRow[]): boolean => rows.some(({ voiceSeconds }) => voiceSeconds !== null);

/** How long the scene is by its voice; undefined when that does not say its words, so the estimate counts. */
export const fittingSeconds = ({ state, voiceSeconds }: SceneVoiceRow): number | undefined => (state.kind === 'fits' ? (voiceSeconds ?? undefined) : undefined);

/** The link under the scene list: how many of the scenes with words have a voice, or that a recording waits to be used. */
export function voiceLinkWords(rows: readonly SceneVoiceRow[], hasTake = false): string {
  if (hasTake) return 'Voice · recording not saved';
  const withWords = rows.filter(({ hasWords }) => hasWords);
  const voiced = withWords.filter(({ voiceSeconds }) => voiceSeconds !== null);
  return voiced.length === 0 ? 'Voice' : `Voice · ${voiced.length} of ${plural(withWords.length, 'scene')}`;
}

/** The main button; `all`: how many scenes can be made. */
export const generateWords = (needed: number, all: number): string => (needed === all ? 'Generate voice' : `Generate voice for ${plural(needed, 'scene')}`);

export const voiceEstimateWords = (scenes: number, { seconds, costUsd }: VoiceEstimate): string =>
  `${plural(scenes, 'scene')} · about ${formatDuration(seconds)} of speech · at most ${dollars(costUsd)}`;

/** The question before every scene is made again. */
export function makeAllAgainWords(scenes: number, { seconds, costUsd }: VoiceEstimate): string {
  const question = scenes === 1 ? 'Make the voice of the scene again? It replaces the voice it has.' : `Make the voice of all ${scenes} scenes again? It replaces the voice they have.`;
  return `${question} About ${formatDuration(seconds)} of speech, at most ${dollars(costUsd)}.`;
}

/** The line of a run under way. */
export function runWords({ status, isWaiting, done, failed, total }: VoiceRunState): string {
  if (status === 'stopping') return 'Stopping. The scenes under way are finished.';
  if (isWaiting) return "Google's limit is reached. It goes on by itself in about a minute.";
  return `Making the voice: ${done.length + failed.length} of ${plural(total, 'scene')}`;
}

/** What a run that has ended made. Without a message of its own, one that did not try every scene was stopped. */
export function runEndWords({ done, failed, total, message }: VoiceRunState): string {
  const made = done.length === 0 ? 'No voice was made.' : `The voice of ${plural(done.length, 'scene')} is ready.`;
  return message === null && done.length + failed.length < total ? `Stopped. ${made}` : made;
}

/** 'Scene 2 "The plan": <why>' for a scene that could not be made. */
export function failedSceneWords(scenes: readonly StoryboardScene[], { sceneId, message }: VoiceRunState['failed'][number]): string {
  const index = scenes.findIndex(({ id }) => id === sceneId);
  if (index < 0) return `A deleted scene: ${message}`;
  const title = oneLine(scenes[index].title);
  return `Scene ${index + 1}${title === '' ? '' : ` "${title}"`}: ${message}`;
}
