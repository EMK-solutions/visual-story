import type { MoveCameras } from './anchor';
import { blendNested, resolveWorldStates } from './nesting';
import { assertFrameParents } from './frames';
import { easeProgress, windowed, type MotionSample } from './interpolate';
import { countedShare, counting, hiddenFrame, looked, sampleElement, TYPING_SHARE, typed } from './frame-sample';
import { segmentIdsOf, segmentSeconds } from './speech';
import { moveView, outputView, projectViews, viewOf, type MoveView } from './staging/viewport';
import { retimed } from './voice/retime';
import type {
  Element,
  ElementFrameState,
  ElementState,
  FrameState,
  HoldSegment,
  Project,
  Snapshot,
  Speech,
  SpeechSegment,
  Story,
  Timeline,
  TimelineSegment,
  TimingWindow,
  Transition,
  TransitionEase,
  TransitionPath,
  TransitionSegment,
  TransitionVia,
} from './types';

interface OrderedBeat {
  sceneId: string;
  sceneIndex: number;
  beatIndex: number;
  beatId: string;
  snapshotId: string;
  speechSegmentId: string;
  moreSegmentIds?: string[];
}

/**
 * Walk scenes and beats in order.
 *
 * A different next snapshot emits a transition, then one hold for that beat's speech,
 * also when the beat has several speech segments.
 * When the next scene's first beat references the same snapshot as the previous
 * scene's last beat, that hold is not replayed: playback stays on the picture
 * already held. A later beat that references the snapshot again (after another
 * snapshot) emits a new transition and a new hold.
 *
 * With `Project.voice` the same segments get the times of the voice.
 */
export interface FrameAt {
  snapshot: Snapshot;
  parent: Snapshot | null;
}

export function resolveTimeline(project: Project): Timeline {
  assertFrameParents(project.story);
  const beats = orderedBeats(project);
  const segments: TimelineSegment[] = [];
  let time = 0;
  let previous: OrderedBeat | null = null;

  for (const current of beats) {
    if (!previous) {
      const hold = holdSegment(project.speech, current, time);
      segments.push(hold);
      time += hold.durationSeconds;
      previous = current;
      continue;
    }

    const sameSnapshot = current.snapshotId === previous.snapshotId;
    const sceneJoin =
      current.sceneIndex !== previous.sceneIndex && current.beatIndex === 0 && sameSnapshot;

    if (sceneJoin) {
      previous = current;
      continue;
    }

    if (!sameSnapshot) {
      const transition = requireTransition(project.story, previous.snapshotId, current.snapshotId);
      for (const via of transition.via ?? []) requireSnapshot(project.story, via.snapshotId);
      for (const leg of transitionLegs(transition)) {
        segments.push(transitionSegment(leg, time));
        time += leg.durationSeconds;
      }
    }

    const hold = holdSegment(project.speech, current, time);
    segments.push(hold);
    time += hold.durationSeconds;
    previous = current;
  }

  return project.voice ? retimed(segments, project.voice, project) : { segments, durationSeconds: time };
}

export function projectDuration(project: Project): number {
  return resolveTimeline(project).durationSeconds;
}

/** Time just inside the first hold of a snapshot, for a paused jump to that still. */
export function holdStart(project: Project, snapshotId: string): number | null {
  const hold = resolveTimeline(project).segments.find(
    (segment): segment is HoldSegment => segment.kind === 'hold' && segment.snapshotId === snapshotId,
  );
  if (!hold) return null;
  return hold.startSeconds + Math.min(0.05, hold.durationSeconds / 2);
}

const FALLBACK_MOVE = { durationSeconds: 1.2, ease: 'settle' as const, path: 'straight' as const };

/**
 * The stored move between two stills. When the story only has the opposite
 * direction, `reverse` is set and the same curve is sampled backward.
 */
export function directedMove(
  story: Story,
  fromSnapshotId: string,
  toSnapshotId: string,
): {
  durationSeconds: number;
  ease: TransitionEase;
  path: TransitionPath;
  reverse: boolean;
  timing?: Record<string, TimingWindow>;
} {
  const forward = story.transitions.find(
    (item) => item.fromSnapshotId === fromSnapshotId && item.toSnapshotId === toSnapshotId,
  );
  if (forward) {
    return moveSample(forward, false);
  }
  const backward = story.transitions.find(
    (item) => item.fromSnapshotId === toSnapshotId && item.toSnapshotId === fromSnapshotId,
  );
  if (backward) {
    return moveSample(backward, true);
  }
  for (const transition of story.transitions) {
    const stops = stopIds(transition);
    const fromIndex = stops.indexOf(fromSnapshotId);
    const toIndex = stops.indexOf(toSnapshotId);
    if (fromIndex < 0 || toIndex < 0 || Math.abs(fromIndex - toIndex) !== 1) continue;
    const legIndex = Math.min(fromIndex, toIndex);
    const durationSeconds = legDurations(transition)[legIndex] ?? transition.durationSeconds;
    return {
      durationSeconds,
      ease: transition.ease ?? 'settle',
      path: transition.path ?? 'straight',
      reverse: fromIndex > toIndex,
    };
  }
  return { ...FALLBACK_MOVE, reverse: false };
}

const CONTENT_SLIDE = 1100;

/**
 * Picture while moving from one still to another. `progress` is 0 at `from` and 1 at `to`.
 * `return` is the static-mode note: the note that is leaving slides off to the right,
 * and the note that is entering comes in from the right as well, so the move stays
 * clear of a rail on the left. Icons keep their authored path.
 */
export function blendSnapshots(
  project: Project,
  fromSnapshotId: string,
  toSnapshotId: string,
  progress: number,
  motion: 'direct' | 'return' = 'direct',
): FrameState {
  const move = directedMove(project.story, fromSnapshotId, toSnapshotId);
  const clock = clampTime(progress, 1);
  const from = requireSnapshot(project.story, move.reverse ? toSnapshotId : fromSnapshotId);
  const to = requireSnapshot(project.story, move.reverse ? fromSnapshotId : toSnapshotId);
  const progressed = move.reverse ? 1 - clock : clock;
  const view = moveView(projectViews(project), from, to, progressed, move.ease);
  const world = blendNested(project.story.elements, {
    from: from.states,
    to: to.states,
    progressOf: (element) => windowed(progressed, move.timing?.[element.id]).progress,
    opacityOf: (element) => windowed(progressed, move.timing?.[element.id]).opacity,
    progress: progressed,
    ...blendIn(view, move),
    ...(motion === 'return'
      ? { endsOf: (element: Element, fromState?: ElementState, toState?: ElementState) => returnContent(element.content.kind, fromState, toState) }
      : {}),
  });
  const elements = project.story.elements.map((element) => {
    const state = world[element.id];
    if (!state) return hiddenFrame(element.id);
    // TT P5: both ends' looks and the share of the move, in the stored direction, so a reversed pose mixes the right way round.
    const share = easeProgress(move.ease, windowed(progressed, move.timing?.[element.id]).progress);
    return looked(sampleElement(element, state, 0), from.states[element.id], to.states[element.id], share);
  });
  return {
    timeSeconds: 0,
    elements,
    ...view.now,
  };
}

/**
 * How the boxes of a move blend, from the one view that also gives its camera and viewport, so they always agree. While
 * the viewport changes its size, boxes move in step with it, and what is anchored to the view keeps its size in pixels.
 */
function blendIn({ from, to, now, isResized }: MoveView, { ease, path }: Pick<TransitionSegment, 'ease' | 'path'>): { motion: MotionSample; cameras: MoveCameras } {
  const cameras = { from: from.camera, to: to.camera, now: now.camera };
  if (!isResized) return { motion: { ease, path }, cameras };
  return { motion: { ease, path, isInStep: true }, cameras: { ...cameras, sizes: { from: from.viewport, to: to.viewport, now: now.viewport } } };
}

function returnContent(
  kind: string,
  from: ElementState | undefined,
  to: ElementState | undefined,
): { from: ElementState; to: ElementState } | null {
  if (!from || !to) return null;
  if (kind !== 'plate' && kind !== 'copy') return null;
  const fromVisible = from.opacity > 0.2;
  const toVisible = to.opacity > 0.2;
  if (fromVisible && !toVisible) {
    return { from, to: { ...from, x: from.x + CONTENT_SLIDE, opacity: 0 } };
  }
  if (!fromVisible && toVisible) {
    return { from: { ...to, x: to.x + CONTENT_SLIDE, opacity: 0 }, to };
  }
  return null;
}

/** Every story element's box at `timeSeconds`. Elements missing from the still are hidden. */
export function stateAt(project: Project, timeSeconds: number): FrameState {
  const timeline = resolveTimeline(project);
  const time = clampTime(timeSeconds, timeline.durationSeconds);
  const located = locate(timeline, time);
  if (!located) return { timeSeconds: time, elements: project.story.elements.map(({ id }) => hiddenFrame(id)), ...outputView(project.frame) };
  const { segment, progress } = located;
  if (segment.kind === 'hold') {
    const snapshot = requireSnapshot(project.story, segment.snapshotId);
    return { timeSeconds: time, elements: heldBoxes(project, snapshot, { segment, progress }, time, isShownBefore(timeline, located)), ...viewOf(project, snapshot) };
  }
  const [from, to] = endsOf(project.story, segment);
  const view = moveView(projectViews(project), from, to, progress, segment.ease);
  return { timeSeconds: time, elements: movingBoxes(project, { segment, progress, from, to, view }, time, isShownBefore(timeline, located)), ...view.now };
}

/** What is on screen at a time: a still that is held, or a move and its eased share. */
export type Moment = { kind: 'hold'; snapshot: Snapshot } | { kind: 'move'; from: Snapshot; to: Snapshot; share: number };

/** The moment at `timeSeconds`. `null` for a story without segments. */
export function momentAt(project: Project, timeSeconds: number): Moment | null {
  const timeline = resolveTimeline(project);
  const located = locate(timeline, clampTime(timeSeconds, timeline.durationSeconds));
  if (!located) return null;
  const { segment, progress } = located;
  if (segment.kind === 'hold') return { kind: 'hold', snapshot: requireSnapshot(project.story, segment.snapshotId) };
  const [from, to] = endsOf(project.story, segment);
  return { kind: 'move', from, to, share: easeProgress(segment.ease, progress) };
}

/**
 * The still under the playhead. During a move, this is the frame being entered.
 * `parent` is set when that still is a sub-frame.
 */
export function frameAt(project: Project, timeSeconds: number): FrameAt | null {
  const timeline = resolveTimeline(project);
  const located = locate(timeline, clampTime(timeSeconds, timeline.durationSeconds));
  if (!located) return null;
  const next = timeline.segments[located.index + 1];
  const snapshotId =
    located.segment.kind === 'hold'
      ? located.segment.snapshotId
      : next?.kind === 'hold'
        ? next.snapshotId
        : located.segment.toSnapshotId;
  const snapshot = requireSnapshot(project.story, snapshotId);
  const parent = snapshot.parentSnapshotId
    ? requireSnapshot(project.story, snapshot.parentSnapshotId)
    : null;
  return { snapshot, parent };
}

/** The stills the frame at `timeSeconds` is drawn from: the one held, or the two ends of a move. */
export function snapshotsAt(project: Project, timeSeconds: number): Snapshot[] {
  const timeline = resolveTimeline(project);
  const segment = locate(timeline, clampTime(timeSeconds, timeline.durationSeconds))?.segment;
  if (!segment) return [];
  const ids = segment.kind === 'hold' ? [segment.snapshotId] : [segment.fromSnapshotId, segment.toSnapshotId];
  return ids.map((id) => requireSnapshot(project.story, id));
}

/** Snapshot id while the playhead is holding a still. A move returns null. */
export function heldSnapshotId(project: Project, timeSeconds: number): string | null {
  const timeline = resolveTimeline(project);
  const located = locate(timeline, clampTime(timeSeconds, timeline.durationSeconds));
  if (!located || located.segment.kind !== 'hold') return null;
  return located.segment.snapshotId;
}

/** Speech under the playhead. During a move, this is the first segment of the still being entered. */
export function speechAt(project: Project, timeSeconds: number): SpeechSegment | null {
  const timeline = resolveTimeline(project);
  const time = clampTime(timeSeconds, timeline.durationSeconds);
  const located = locate(timeline, time);
  if (!located) return null;
  if (located.segment.kind === 'hold') {
    const started = (located.segment.moreStartSeconds ?? []).filter((startSeconds) => startSeconds <= time).length;
    return findSpeech(project.speech, segmentIdsOf(located.segment)[started]);
  }
  const next = timeline.segments[located.index + 1];
  if (next?.kind === 'hold') return findSpeech(project.speech, next.speechSegmentId);
  return null;
}

/** The boxes of a held still. One that shows again (`back`, `return`; `isAgain`) keeps its text whole. */
function heldBoxes(project: Project, snapshot: Snapshot, held: LocatedHold, time: number, isAgain: boolean): ElementFrameState[] {
  const world = resolveWorldStates(project.story.elements, snapshot.states);
  const progress = firstSegmentProgress(held, time);
  const letters = isAgain ? 1 : Math.min(1, progress / TYPING_SHARE);
  const counted = isAgain ? 1 : countedShare(time - held.segment.startSeconds, firstSegmentSeconds(held.segment));
  return project.story.elements.map((element) =>
    counting(typed(sampleElement(element, world[element.id], time), snapshot.states[element.id]?.typing === true, letters), snapshot.states[element.id]?.counting === true, counted, snapshot.states[element.id]?.countFrom),
  );
}

/** A move at one moment: its ends and its view. */
interface MovingSegment {
  segment: TransitionSegment;
  progress: number;
  from: Snapshot;
  to: Snapshot;
  view: MoveView;
}

function movingBoxes(project: Project, { segment, progress, from, to, view }: MovingSegment, time: number, isAgain: boolean): ElementFrameState[] {
  const world = blendNested(project.story.elements, {
    from: from.states,
    to: to.states,
    progressOf: (element) => windowed(progress, segment.timing?.[element.id]).progress,
    opacityOf: (element) => windowed(progress, segment.timing?.[element.id]).opacity,
    progress,
    ...blendIn(view, segment),
  });
  return project.story.elements.map((element) => {
    const entering = !isAgain && to.states[element.id]?.typing === true && from.states[element.id]?.typing !== true;
    const isCounting = !isAgain && to.states[element.id]?.counting === true && from.states[element.id]?.counting !== true;
    const frame = counting(typed(sampleElement(element, world[element.id], time), entering, 0), isCounting, 0, to.states[element.id]?.countFrom);
    const share = easeProgress(segment.ease, windowed(progress, segment.timing?.[element.id]).progress);
    return looked(frame, from.states[element.id], to.states[element.id], share);
  });
}

/** How long the first speech segment of a hold lasts. */
function firstSegmentSeconds(segment: HoldSegment): number {
  return (segment.moreStartSeconds?.[0] ?? segment.startSeconds + segment.durationSeconds) - segment.startSeconds;
}

/** How much of the first speech segment has passed. Without further segments: the progress of the hold, unchanged. */
function firstSegmentProgress({ segment, progress }: LocatedHold, time: number): number {
  const end = segment.moreStartSeconds?.[0];
  if (end === undefined) return progress;
  const seconds = end - segment.startSeconds;
  return seconds <= 0 ? 1 : Math.min(1, (time - segment.startSeconds) / seconds);
}

/** Whether the still being held or entered was held earlier in the story. */
function isShownBefore(timeline: Timeline, { index, segment }: LocatedSegment): boolean {
  const id = segment.kind === 'hold' ? segment.snapshotId : segment.toSnapshotId;
  return timeline.segments.slice(0, index).some((earlier) => earlier.kind === 'hold' && earlier.snapshotId === id);
}

function endsOf(story: Story, segment: TransitionSegment): [from: Snapshot, to: Snapshot] {
  return [requireSnapshot(story, segment.fromSnapshotId), requireSnapshot(story, segment.toSnapshotId)];
}

function orderedBeats(project: Project): OrderedBeat[] {
  const beats: OrderedBeat[] = [];
  project.story.sceneIds.forEach((sceneId, sceneIndex) => {
    const scene = project.story.scenes[sceneId];
    if (!scene) throw new Error(`Story sceneIds references unknown scene "${sceneId}"`);
    scene.beats.forEach((beat, beatIndex) => {
      requireSnapshot(project.story, beat.snapshotId);
      for (const segmentId of segmentIdsOf(beat)) speechDuration(project.speech, segmentId);
      beats.push({
        sceneId,
        sceneIndex,
        beatIndex,
        beatId: beat.id,
        snapshotId: beat.snapshotId,
        speechSegmentId: beat.speechSegmentId,
        ...(beat.moreSegmentIds ? { moreSegmentIds: beat.moreSegmentIds } : {}),
      });
    });
  });
  return beats;
}

/** One hold for everything that is said in a beat: as long as its segments together. */
function holdSegment(speech: Speech, beat: OrderedBeat, startSeconds: number): HoldSegment {
  let durationSeconds = speechDuration(speech, beat.speechSegmentId);
  const moreStartSeconds = (beat.moreSegmentIds ?? []).map((segmentId) => {
    const start = startSeconds + durationSeconds;
    durationSeconds += speechDuration(speech, segmentId);
    return start;
  });
  return {
    kind: 'hold',
    snapshotId: beat.snapshotId,
    speechSegmentId: beat.speechSegmentId,
    ...(beat.moreSegmentIds ? { moreSegmentIds: beat.moreSegmentIds, moreStartSeconds } : {}),
    beatId: beat.beatId,
    sceneId: beat.sceneId,
    startSeconds,
    durationSeconds,
  };
}

function transitionLegs(transition: Transition): Transition[] {
  const stops = stopIds(transition);
  const durations = legDurations(transition);
  return stops.slice(0, -1).map((fromSnapshotId, index) => ({
    id: index === stops.length - 2 ? transition.id : `${transition.id}__${stops[index + 1]}`,
    fromSnapshotId,
    toSnapshotId: stops[index + 1] ?? transition.toSnapshotId,
    durationSeconds: durations[index] ?? transition.durationSeconds,
    ease: transition.ease,
    path: transition.path,
    ...(transition.timing && index === stops.length - 2 ? { timing: transition.timing } : {}),
  }));
}

function stopIds(transition: Transition): string[] {
  return [transition.fromSnapshotId, ...(transition.via ?? []).map((via) => via.snapshotId), transition.toSnapshotId];
}

function legDurations(transition: Transition): number[] {
  return [...(transition.via ?? []).map((via: TransitionVia) => via.durationSeconds), transition.durationSeconds];
}

function moveSample(transition: Transition, reverse: boolean) {
  return {
    durationSeconds: reverse ? transition.durationSeconds : legDurations(transition).reduce((sum, duration) => sum + duration, 0),
    ease: transition.ease ?? 'settle',
    path: transition.path ?? 'straight',
    reverse,
    // The window is on the stored direction's progress, so a reversed move reuses it as is.
    ...(transition.timing ? { timing: transition.timing } : {}),
  };
}

function transitionSegment(transition: Transition, startSeconds: number): TransitionSegment {
  return {
    kind: 'transition',
    transitionId: transition.id,
    fromSnapshotId: transition.fromSnapshotId,
    toSnapshotId: transition.toSnapshotId,
    startSeconds,
    durationSeconds: transition.durationSeconds,
    ease: transition.ease ?? 'settle',
    path: transition.path ?? 'straight',
    ...(transition.timing ? { timing: transition.timing } : {}),
  };
}

interface LocatedSegment {
  index: number;
  segment: TimelineSegment;
  progress: number;
}

/** A located segment of kind `hold`. */
interface LocatedHold {
  segment: HoldSegment;
  progress: number;
}

function locate(timeline: Timeline, time: number): LocatedSegment | null {
  const { segments } = timeline;
  if (segments.length === 0) return null;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (!segment) continue;
    const end = segment.startSeconds + segment.durationSeconds;
    const isLast = index === segments.length - 1;
    const zeroHold = segment.durationSeconds === 0 && time === segment.startSeconds;
    if (time < end || zeroHold || (isLast && time <= end)) {
      const span = segment.durationSeconds;
      const raw = span === 0 ? 1 : (time - segment.startSeconds) / span;
      return { index, segment, progress: clampTime(raw, 1) };
    }
  }
  const lastIndex = segments.length - 1;
  const last = segments[lastIndex];
  if (!last) return null;
  return { index: lastIndex, segment: last, progress: 1 };
}

export function requireSnapshot(story: Story, snapshotId: string): Snapshot {
  const snapshot = story.snapshots.find((item) => item.id === snapshotId);
  if (!snapshot) throw new Error(`Unknown snapshot "${snapshotId}"`);
  return snapshot;
}

function requireTransition(story: Story, fromSnapshotId: string, toSnapshotId: string): Transition {
  const transition = story.transitions.find(
    (item) => item.fromSnapshotId === fromSnapshotId && item.toSnapshotId === toSnapshotId,
  );
  if (!transition) {
    throw new Error(`No transition from "${fromSnapshotId}" to "${toSnapshotId}"`);
  }
  return transition;
}

function speechDuration(speech: Speech, segmentId: string): number {
  const segment = findSpeech(speech, segmentId);
  if (!segment) throw new Error(`Unknown speech segment "${segmentId}"`);
  const seconds = segmentSeconds(segment);
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new Error(`Speech segment "${segmentId}" has an invalid duration`);
  }
  return seconds;
}

function findSpeech(speech: Speech, segmentId: string): SpeechSegment | null {
  return speech.segments.find((segment) => segment.id === segmentId) ?? null;
}

function clampTime(time: number, duration: number): number {
  if (!Number.isFinite(time) || time < 0) return 0;
  if (time > duration) return duration;
  return time;
}
