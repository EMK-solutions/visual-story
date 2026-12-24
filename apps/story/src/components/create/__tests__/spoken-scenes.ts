import type { RecordingPart, Transcript } from '@visual-flow/story-core';
import type { SceneVoice, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { generatedOf, ownViewOf, recordingOf } from './recordings-state';

/** Five short scenes, and recordings that say them at half a second per word. */
export const SPEECHES = ['Red apples grow here.', 'Yellow taxis wait outside.', 'Seven sailors crossed the ocean.', 'Purple mountains touch clouds.', 'Our budget doubled last year.'];
export const SPOKEN_SCENES = SPEECHES.map((speech, index): StoryboardScene => ({ id: `scene-${index + 1}`, title: '', shows: '', speech }));

export function saying(text: string): Transcript {
  const words = text.split(' ').map((word, index) => ({ text: word, startSeconds: index / 2, endSeconds: (index + 1) / 2 }));
  return { words, durationSeconds: words.length / 2 };
}
export const partOf = (recordingId: string, fromSeconds: number, toSeconds: number): RecordingPart => ({ recordingId, fromSeconds, toSeconds });

/** Own recordings by what is said in them, named `<id>.mp4`, and the generated r9. */
export function saidView(said: Readonly<Record<string, string>>, scenes: Record<string, SceneVoice> = {}): VoiceView {
  const entries = Object.entries(said);
  const { voice } = ownViewOf([...entries.map(([id, text]) => recordingOf(id, { durationSeconds: saying(text).durationSeconds })), generatedOf('r9')], scenes);
  return { voice, transcripts: Object.fromEntries(entries.map(([id, text]) => [id, saying(text)])) };
}
