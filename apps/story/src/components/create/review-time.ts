import { stillTime, storylineOutline, type OutlineBeat, type Project, type StorylineOutline } from '@visual-flow/story-core';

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
  /** Only with a voice: where the words of this frame begin, and where they end inside its hold. */
  enterSeconds?: number;
  restSeconds?: number;
  /** Only with steps of a reveal (interim pictures): where the first step to this frame begins, and where each step stands. */
  leadSeconds?: number;
  stepHolds?: readonly { startSeconds: number; endSeconds: number }[];
}

/** The outline Review plays by. With a voice every key frame is a stop, also one the voice runs across. */
export function reviewOutline(project: Project): StorylineOutline {
  const outline = storylineOutline(project);
  if (!project.voice) return outline;
  const scenes = outline.scenes.map((scene) => ({ ...scene, beats: scene.beats.map((beat) => ({ ...beat, isStop: beat.kind === 'key' && !beat.joined })) }));
  return { ...outline, scenes, stops: scenes.flatMap(({ beats }) => beats.filter((beat) => beat.isStop)) };
}

/** Every stop of the outline, in order. */
export const reviewStops = (project: Project): ReviewStop[] => stopsOfOutline(reviewOutline(project));

const endOf = ({ startSeconds, durationSeconds }: OutlineBeat): number => startSeconds + durationSeconds;

export function stopsOfOutline(outline: StorylineOutline): ReviewStop[] {
  const sceneStarts = new Map(outline.scenes.map((scene) => [scene.sceneId, scene.startSeconds]));
  const steps = stepsBefore(outline);
  return outline.stops.map((stop, index) => ({
    ...stepTimes(steps[index] ?? [], index === outline.stops.length - 1 ? (steps[index + 1] ?? []) : []),
    frameId: stop.snapshotId,
    sceneId: stop.sceneId,
    startSeconds: stop.startSeconds,
    endSeconds: endOf(stop),
    stillSeconds: stillTime(stop),
    ...(stop.enterSeconds === undefined ? {} : { enterSeconds: enterOf(outline.stops[index - 1], sceneStarts.get(stop.sceneId)), restSeconds: stop.restSeconds }),
  }));
}

/** The interim pictures (the steps of a reveal) that lead to each stop; the last entry holds those after the last stop. */
function stepsBefore(outline: StorylineOutline): OutlineBeat[][] {
  const groups: OutlineBeat[][] = [[]];
  for (const beat of outline.scenes.flatMap((scene) => scene.beats)) {
    if (beat.isStop) groups.push([]);
    else if (beat.kind === 'interim') groups.at(-1)?.push(beat);
  }
  return groups;
}

/** Where the steps to a stop begin, and every time a step stands. */
function stepTimes(leading: readonly OutlineBeat[], trailing: readonly OutlineBeat[]): Pick<ReviewStop, 'leadSeconds' | 'stepHolds'> {
  const holds = [...leading, ...trailing].map((beat) => ({ startSeconds: beat.startSeconds, endSeconds: endOf(beat) }));
  return holds.length === 0 ? {} : { ...(leading[0] ? { leadSeconds: leading[0].startSeconds } : {}), stepHolds: holds };
}

/** With a voice: what an interim picture says before a frame belongs to that frame, but not what the scene before says. */
const enterOf = (before: OutlineBeat | undefined, sceneStart = 0): number => (before ? Math.max(endOf(before), sceneStart) : 0);

/** The last stop whose hold has started, with a voice the last one whose words have; 0 before the first; -1 without stops. */
export function stopIndexAt(stops: readonly ReviewStop[], seconds: number): number {
  const started = stops.filter((stop) => (stop.enterSeconds ?? stop.leadSeconds ?? stop.startSeconds) <= seconds + TOLERANCE).length;
  return stops.length === 0 ? -1 : Math.max(0, started - 1);
}

/** Inside a hold of a frame or of a step to one, both ends included. */
export function isHeldAt(stops: readonly ReviewStop[], seconds: number): boolean {
  return stops.some((stop) => [stop, ...(stop.stepHolds ?? [])].some((hold) => seconds >= hold.startSeconds - TOLERANCE && seconds <= hold.endSeconds + TOLERANCE));
}

/** Where *Play this move* starts: just before the hold before ends, never before that frame's still. With a voice: at the first word of the frame. */
export function moveStart(stops: readonly ReviewStop[], index: number): number {
  const enterSeconds = stops[index]?.enterSeconds;
  if (enterSeconds !== undefined) return enterSeconds;
  const before = stops[index - 1];
  if (!before) return stops[index]?.stillSeconds ?? 0;
  return Math.max(before.stillSeconds, before.endSeconds - MOVE_LEAD_SECONDS);
}
