import type { StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { recordingUse, scenesWords } from './recording-words';
import { formatDuration, plural } from './scene-list';

/** What the page *Scenes from recordings* and the ways to it say. Pure. */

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

/** Under a corrected sentence. */
export const heardWords = (heard: string): string => `Heard: ${heard}`;
/** What a corrected word means for the voice, said before the scenes are made. */
export const correctionWords = (sentences: number): string =>
  `You corrected ${plural(sentences, 'sentence')}. The sound stays as it is, so ${sentences === 1 ? 'its scene' : 'their scenes'} will say that words differ.`;
