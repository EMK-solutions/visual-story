import { storyLines } from '@visual-flow/story-core';
import { DEMO_STORIES, type FixtureId } from '../src/components/demo-stories';

export const isDemo = (id: string): id is FixtureId => id in DEMO_STORIES;

/** The spoken lines of a demo as it is today (its v1), in order: the segments of its script. */
export function demoSegments(id: FixtureId): string[] {
  return storyLines(DEMO_STORIES[id].build())
    .map(({ text }) => text.trim())
    .filter((text) => text !== '');
}
