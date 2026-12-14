import { speechReader } from '../speech';
import { resolveTimeline } from '../timeline';
import type { Project } from '../types';

/** One line of the story to read aloud: one speech segment of a beat. */
export interface StoryLine {
  beatId: string;
  /** Empty for a beat without words; VS2 needs its place. */
  text: string;
}

/**
 * The lines of a story in playing order, one per speech segment of every hold of
 * the timeline; segments of one beat repeat its id. A scene join, which is not
 * spoken a second time, gives no line. One speech segment used by two beats gives
 * two lines.
 */
export function storyLines(project: Project): StoryLine[] {
  const read = speechReader(project.speech);
  return resolveTimeline(project).segments.flatMap((segment) =>
    segment.kind === 'hold' ? read(segment).map(({ text }) => ({ beatId: segment.beatId, text })) : [],
  );
}
