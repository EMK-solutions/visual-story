import type { DraftScene } from '@/lib/scene-draft';
import type { StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { ProposalSource } from './proposal-words';
import { recordingUse, scenesWords } from './recording-words';
import { formatDuration, plural } from './scene-list';

/** What the pages *Scenes from recordings* and *Scenes from your script* and the ways to them say. Pure. */

export const SPLIT = 'Split into scenes';
export const SPLIT_HINT = 'For a text without scene titles. You choose the scenes, or let AI propose them.';
/** Such a script says itself where its scenes start. */
export const HAS_SCENES = 'This script has scenes already. Use "Read into scenes".';

export const START_HINT = 'Speak first, write later. The words of your recordings become the script.';
/** On the page to record, when no scene is to be read. */
export const SPEAK_FREELY = 'Say what the story tells, in your own words. You divide it into scenes afterwards.';
export const UNSAVED_TAKE = 'A recording is not saved yet.';
export const NO_RECORDINGS = 'Record, or add sound and video files. Their words become the script.';
export const NOTHING_TICKED = 'Tick the recordings to make scenes from.';

export const recordingsHereWords = (count: number): string => `${plural(count, 'recording')} ${count === 1 ? 'is' : 'are'} here.`;

/** Beside a recording: which scenes have it already, or why it has no sentences; '' when it is free. */
export function draftUseWords(voice: StoryVoice, scenes: readonly StoryboardScene[], recordingId: string, { hasWords, sentences }: { hasWords: boolean; sentences: number }): string {
  if (!hasWords) return 'Words not known yet';
  if (sentences === 0) return 'No words in it';
  const { plays, keeps } = recordingUse(voice, scenes, recordingId);
  if (plays.length > 0) return scenesWords(plays);
  return keeps.length > 0 ? `Kept by ${scenesWords(keeps).toLowerCase()}` : '';
}

/** Above the first sentence of a recording. `number`: in the list, from 1. */
export const recordingLabel = (number: number, name: string): string => `Recording ${number} · ${name}`;

export const START_SCENE = 'Start a scene here';
/** `number`: of the scene that goes to the one before it. */
export const joinWords = (number: number): string => `Join with scene ${number - 1}`;

export const wordCount = (text: string): number => text.match(/\S+/g)?.length ?? 0;
export const sceneLengthWords = (seconds: number, words: number): string => `${formatDuration(seconds)} · ${plural(words, 'word')}`;

/** Under a corrected sentence. `isWritten`: it was not heard, it stands in a script. */
export const heardWords = (heard: string, isWritten = false): string => `${isWritten ? 'Before' : 'Heard'}: ${heard}`;
/** What a corrected word means for the voice, said before the scenes are made. */
export const correctionWords = (sentences: number): string =>
  `You corrected ${plural(sentences, 'sentence')}. The sound stays as it is, so ${sentences === 1 ? 'its scene' : 'their scenes'} will say that words differ.`;

export const draftTotalsWords = (drafted: readonly DraftScene[]): string => {
  const words = drafted.reduce((sum, { speech }) => sum + wordCount(speech), 0);
  const seconds = drafted.reduce((sum, scene) => sum + scene.seconds, 0);
  return `${plural(drafted.length, 'scene')} · ${plural(words, 'word')} · ${formatDuration(seconds)}`;
};
export const makeWords = (scenes: number): string => `Make ${plural(scenes, 'scene')}`;
/** The storage of the browser is full or not allowed. */
export const NOT_KEPT = 'This browser cannot keep your changes on this page. They are gone when you reload it, close the storyboard or open another variant.';
export const MAKING = 'Making the scenes…';
/** Under the button. `existing`: how many scenes the story has. */
export function beforeMakeWords(scenes: number, existing: number): string {
  const safe = 'Nothing in the storyboard changes before this.';
  if (existing === 0) return safe;
  return `${safe} ${scenes === 1 ? 'It comes' : 'They come'} after the ${existing === 1 ? 'scene' : `${existing} scenes`} you have.`;
}
/** Above the first new scene. */
export const madeWords = (scenes: number, source: ProposalSource): string => `${plural(scenes, 'scene')} ${scenes === 1 ? 'was' : 'were'} added from your ${source}.`;
