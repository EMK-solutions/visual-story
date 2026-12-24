import type { RecordingPart, UnusedPart } from '@visual-flow/story-core';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { partsInUse, withoutRecording, type Recording, type SceneVoiceState, type StoryVoice, type VoiceView } from '@/lib/story-voice';
import type { ProposalRow } from '@/lib/voice-proposal';
import type { AddItem } from './adding';
import { formatElapsed } from './create-outcome';
import { listed } from './reach-words';
import { plural } from './scene-list';
import type { OriginalState } from './use-originals';
import { differWords } from './voice-words';

/** What the Voice panel says about the author's own recordings. Pure. */

export const RECORDINGS_HINT =
  'Sound or video, up to 15 minutes each. Only the sound goes to Google, which finds the words. With a free key it costs nothing, and Google may use the sound to improve its products. Otherwise 15 minutes cost about $0.05.';
/** Before the sound of a take that could not be saved is dropped. */
export const DROP_TAKE_QUESTION = 'This recording is not saved. Throw it away?';

const ONLY_SOUND = 'Only the sound is kept.';
const PERCENT = 100;

/** How far a sound is on its way; for one that failed: why. */
export function itemWords({ stage, progress, message }: AddItem): string {
  switch (stage) {
    case 'waiting':
      return 'Waiting';
    case 'reading':
      return `Reading the sound · ${Math.round(progress * PERCENT)}%`;
    case 'saving':
      return 'Saving';
    case 'finding-words':
      return 'Finding the words';
    case 'done':
      return 'Ready';
    case 'failed':
      return message ?? 'The sound could not be added.';
  }
}

/** The sound of the microphone is only in the page: hiding its line throws it away. */
export const isUnsavedTake = ({ sceneIds, recordingId, canRetry }: AddItem): boolean => sceneIds !== null && recordingId === null && canRetry;

/** The author's own recordings, in the order of the document. A generated one belongs to its scene. */
export const ownRecordings = ({ recordings }: StoryVoice): Recording[] => recordings.filter(({ source }) => source !== 'generated');

/** 'Scene 2', 'Scenes 1, 2 and 4', from places that count from 0. */
export const scenesWords = (positions: readonly number[]): string => `${positions.length === 1 ? 'Scene' : 'Scenes'} ${listed(positions.map((position) => String(position + 1)))}`;

export interface RecordingUse {
  /** Places of the scenes of the script that play it now. */
  plays: number[];
  /** Of those that only keep it, beside the voice they use. */
  keeps: number[];
}

export function recordingUse(voice: StoryVoice, scenes: readonly StoryboardScene[], recordingId: string): RecordingUse {
  const use: RecordingUse = { plays: [], keeps: [] };
  scenes.forEach(({ id }, position) => {
    const own = Object.hasOwn(voice.scenes, id) ? (voice.scenes[id].own ?? []) : [];
    const isOfRecording = (part: { recordingId: string }): boolean => part.recordingId === recordingId;
    if (partsInUse(voice, id).some(isOfRecording)) use.plays.push(position);
    else if (own.some(isOfRecording)) use.keeps.push(position);
  });
  return use;
}

/** Which scenes play a recording, or why none can. */
export function recordingUseWords({ voice, transcripts }: VoiceView, scenes: readonly StoryboardScene[], recordingId: string): string {
  if (!Object.hasOwn(transcripts, recordingId)) return 'Words not known yet';
  const { plays } = recordingUse(voice, scenes, recordingId);
  return plays.length === 0 ? 'Not used' : scenesWords(plays);
}

/** What became of the file as it came; null: nothing to say. `isAdding`: its file is sent when the words were looked for. */
export function originalWords({ source, originalFile }: Recording, state: OriginalState | undefined, isAdding: boolean): string | null {
  if (state?.status === 'sending') return 'Keeping the original file…';
  if (state?.status === 'failed') return `${ONLY_SOUND} ${state.message}`;
  return source === 'microphone' || originalFile !== undefined || isAdding ? null : ONLY_SOUND;
}

/** The question before a recording is deleted: what every scene that has it loses. */
export function deleteRecordingWords(voice: StoryVoice, scenes: readonly StoryboardScene[], { id, name, source }: Recording): string {
  const { plays, keeps } = recordingUse(voice, scenes, id);
  const after = withoutRecording(voice, id).scenes;
  const goesBack = (position: number): boolean => after[scenes[position].id]?.use === 'generated';
  const losing = plays.filter((position) => !goesBack(position));
  const returning = plays.filter(goesBack);
  const sentences = [
    `Delete the recording "${name}"?`,
    losing.length === 0 ? null : `${scenesWords(losing)} ${losing.length === 1 ? 'loses' : 'lose'} this voice.`,
    returning.length === 0 ? null : `${scenesWords(returning)} ${returning.length === 1 ? 'goes back to its' : 'go back to their'} generated voice.`,
    keeps.length === 0 ? null : `${scenesWords(keeps)} can no longer switch to it.`,
    source === 'microphone' ? null : 'The file on your computer stays.',
  ];
  return sentences.filter((sentence) => sentence !== null).join(' ');
}

/** 'intro.mp4, 0:21 to 0:48'. */
export function partWords(recordings: readonly Recording[], { recordingId, fromSeconds, toSeconds }: RecordingPart): string {
  const name = recordings.find(({ id }) => id === recordingId)?.name ?? 'A deleted recording';
  return `${name}, ${formatElapsed(fromSeconds)} to ${formatElapsed(toSeconds)}`;
}

/** How a scene would stand with its part. The recordings of the question have words. */
export function proposalStateWords(state: SceneVoiceState): { text: string; isToDo: boolean } {
  return state.kind === 'differs' ? { text: differWords(state.words), isToDo: true } : { text: 'Fits', isToDo: false };
}

export function replacesWords(replaces: ProposalRow['replaces']): string | null {
  if (replaces === null) return null;
  return replaces === 'own' ? 'Replaces my voice' : 'The generated voice is kept';
}

/** Chosen scenes that nothing was said for, from places that count from 0. */
export const notHeardWords = (positions: readonly number[]): string => `${scenesWords(positions)} ${positions.length === 1 ? 'was' : 'were'} not heard.`;

export function unusedWords(unused: readonly UnusedPart[]): string {
  const words = unused.reduce((sum, { text }) => sum + text.split(/\s+/).filter((word) => word !== '').length, 0);
  return `${plural(words, 'word')} ${words === 1 ? 'fits' : 'fit'} no scene`;
}

export const proposalButtonWords = (scenes: number): string => `Use for ${plural(scenes, 'scene')}`;
