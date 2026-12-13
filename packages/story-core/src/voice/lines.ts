import { resolveTimeline } from '../timeline';
import type { Project } from '../types';

/** One line of the story to read aloud: the speech of one beat. */
export interface StoryLine {
  beatId: string;
  /** Empty for a beat without words; VS2 needs its place. */
  text: string;
}

/**
 * The lines of a story in playing order, one per hold of the timeline. A scene
 * join, which is not spoken a second time, gives no line. One speech segment
 * used by two beats gives two lines.
 */
export function storyLines(project: Project): StoryLine[] {
  const texts = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const lines: StoryLine[] = [];
  for (const segment of resolveTimeline(project).segments) {
    if (segment.kind !== 'hold') continue;
    lines.push({ beatId: segment.beatId, text: texts.get(segment.speechSegmentId) ?? '' });
  }
  return lines;
}
