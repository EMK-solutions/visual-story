import { stillTime, storylineOutline, type Project, type StorylineOutline } from '@visual-flow/story-core';

/** The time line of step 4: when each key frame is held and where the page rests on it. Pure. */

/** *Play this move* starts this long before the hold before ends. */
const MOVE_LEAD_SECONDS = 0.4;
const TOLERANCE = 1e-6;

/** One key frame on the time line: its hold, and the moment the page rests on it (`stillTime`). */
export interface ReviewStop {
  frameId: string;
  sceneId: string;
  startSeconds: number;
  endSeconds: number;
  stillSeconds: number;
}

/** Every stop of the outline, in order. */
export const reviewStops = (project: Project): ReviewStop[] => stopsOfOutline(storylineOutline(project));

export function stopsOfOutline(outline: StorylineOutline): ReviewStop[] {
  return outline.stops.map((stop) => ({
    frameId: stop.snapshotId,
    sceneId: stop.sceneId,
    startSeconds: stop.startSeconds,
    endSeconds: stop.startSeconds + stop.durationSeconds,
    stillSeconds: stillTime(stop),
  }));
}

/** The last stop whose hold has started; 0 before the first; -1 without stops. */
export function stopIndexAt(stops: readonly ReviewStop[], seconds: number): number {
  const started = stops.filter((stop) => stop.startSeconds <= seconds + TOLERANCE).length;
  return stops.length === 0 ? -1 : Math.max(0, started - 1);
}

/** Inside a hold, both ends included. */
export function isHeldAt(stops: readonly ReviewStop[], seconds: number): boolean {
  return stops.some((stop) => seconds >= stop.startSeconds - TOLERANCE && seconds <= stop.endSeconds + TOLERANCE);
}

/** Where *Play this move* starts: just before the hold before ends, never before that frame's still. */
export function moveStart(stops: readonly ReviewStop[], index: number): number {
  const before = stops[index - 1];
  if (!before) return stops[index]?.stillSeconds ?? 0;
  return Math.max(before.stillSeconds, before.endSeconds - MOVE_LEAD_SECONDS);
}
