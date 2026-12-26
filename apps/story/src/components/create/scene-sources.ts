import { partsInUse, type StoryVoice } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';

/** Where the voice of a scene comes from: which stretches of which recordings, and who else plays them. Pure. */

export interface SceneSource {
  /** 'My recording "intro.m4a", 0:12–0:40' */
  text: string;
  /** The numbers, from 1, of other scenes that use this recording. */
  sharedWith: number[];
}

const clock = (seconds: number): string => {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

function othersOf(voice: StoryVoice, scenes: readonly StoryboardScene[], sceneId: string, recordingId: string): number[] {
  return scenes.flatMap(({ id }, index) => (id !== sceneId && partsInUse(voice, id).some((part) => part.recordingId === recordingId) ? [index + 1] : []));
}

/** One line per part of the author's recordings, in the order they play; none for a generated voice that only this scene has. */
export function sceneSources(voice: StoryVoice, scenes: readonly StoryboardScene[], sceneId: string): SceneSource[] {
  return partsInUse(voice, sceneId).flatMap(({ recordingId, fromSeconds, toSeconds }) => {
    const recording = voice.recordings.find(({ id }) => id === recordingId);
    if (recording === undefined) return [];
    const sharedWith = othersOf(voice, scenes, sceneId, recordingId);
    if (recording.source === 'generated') return sharedWith.length === 0 ? [] : [{ text: 'Generated sound', sharedWith }];
    return [{ text: `"${recording.name}", ${clock(fromSeconds)}–${clock(toSeconds)} of ${clock(recording.durationSeconds)}`, sharedWith }];
  });
}

/** ' · also used by scenes 2, 3' */
export const sharedWords = (numbers: readonly number[]): string =>
  numbers.length === 0 ? '' : ` · also used by ${numbers.length === 1 ? 'scene' : 'scenes'} ${numbers.join(', ')}`;
