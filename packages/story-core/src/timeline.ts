import { isStrokeContent } from './kinds';
import { blendNested, resolveWorldStates } from './nesting';
import { cameraOrFrame, interpolateCamera } from './camera';
import { assertFrameParents } from './frames';
import { easeProgress, windowProgress } from './interpolate';
import { segmentSeconds } from './speech';
import { flowPhase } from './stroke';
import type {
  Camera,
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
}

const HIDDEN_BOX: ElementState = { x: 0, y: 0, width: 0, height: 0, opacity: 0 };
const VISIBLE_OPACITY = 0.001;

/**
 * Walk scenes and beats in order.
 *
 * A different next snapshot emits a transition, then a hold for that beat's speech.
 * When the next scene's first beat references the same snapshot as the previous
 * scene's last beat, that hold is not replayed: playback stays on the picture
 * already held. A later beat that references the snapshot again (after another
 * snapshot) emits a new transition and a new hold.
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
      const durationSeconds = speechDuration(project.speech, current.speechSegmentId);
      segments.push(holdSegment(current, time, durationSeconds));
      time += durationSeconds;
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

    const durationSeconds = speechDuration(project.speech, current.speechSegmentId);
    segments.push(holdSegment(current, time, durationSeconds));
    time += durationSeconds;
    previous = current;
  }

  return { segments, durationSeconds: time };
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
  const world = blendNested(project.story.elements, {
    from: from.states,
    to: to.states,
    progressOf: (element) => windowProgress(move.reverse ? 1 - clock : clock, move.timing?.[element.id]),
    motion: { ease: move.ease, path: move.path },
    ...(motion === 'return'
      ? { endsOf: (element: Element, fromState?: ElementState, toState?: ElementState) => returnContent(element.content.kind, fromState, toState) }
      : {}),
  });
  const elements = project.story.elements.map((element) => {
    const state = world[element.id];
    return state ? sampleElement(element, state, 0) : hiddenFrame(element.id);
  });
  return {
    timeSeconds: 0,
    elements,
    camera: interpolateCamera(
      cameraOrFrame(project.frame, from.camera),
      cameraOrFrame(project.frame, to.camera),
      move.reverse ? 1 - clock : clock,
      move.ease,
    ),
  };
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
  const elements = boxesAt(project, timeline, time);
  return { timeSeconds: time, elements, camera: cameraAt(project, timeline, time) };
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

/** Speech under the playhead. During a move, this is the sentence of the still being entered. */
export function speechAt(project: Project, timeSeconds: number): SpeechSegment | null {
  const timeline = resolveTimeline(project);
  const located = locate(timeline, clampTime(timeSeconds, timeline.durationSeconds));
  if (!located) return null;
  if (located.segment.kind === 'hold') {
    return findSpeech(project.speech, located.segment.speechSegmentId);
  }
  const next = timeline.segments[located.index + 1];
  if (next?.kind === 'hold') return findSpeech(project.speech, next.speechSegmentId);
  return null;
}

function boxesAt(project: Project, timeline: Timeline, time: number): ElementFrameState[] {
  const located = locate(timeline, time);
  if (!located) {
    return project.story.elements.map((element) => hiddenFrame(element.id));
  }

  if (located.segment.kind === 'hold') {
    const snapshot = requireSnapshot(project.story, located.segment.snapshotId);
    const world = resolveWorldStates(project.story.elements, snapshot.states);
    // A still that shows again (`back`, `return`) keeps its text whole.
    const isAgain = isShownBefore(timeline, located);
    const letters = isAgain ? 1 : Math.min(1, located.progress / TYPING_SHARE);
    const counted = isAgain ? 1 : located.progress / COUNTING_SHARE;
    return project.story.elements.map((element) =>
      counting(typed(sampleElement(element, world[element.id], time), snapshot.states[element.id]?.typing === true, letters), snapshot.states[element.id]?.counting === true, counted),
    );
  }

  const segment = located.segment;
  const isAgain = isShownBefore(timeline, located);
  const from = requireSnapshot(project.story, segment.fromSnapshotId);
  const to = requireSnapshot(project.story, segment.toSnapshotId);
  const world = blendNested(project.story.elements, {
    from: from.states,
    to: to.states,
    progressOf: (element) => windowProgress(located.progress, segment.timing?.[element.id]),
    motion: { ease: segment.ease, path: segment.path },
  });
  return project.story.elements.map((element) => {
    const entering = !isAgain && to.states[element.id]?.typing === true && from.states[element.id]?.typing !== true;
    const isCounting = !isAgain && to.states[element.id]?.counting === true && from.states[element.id]?.counting !== true;
    return counting(typed(sampleElement(element, world[element.id], time), entering, 0), isCounting, 0);
  });
}

/** Whether the still being held or entered was held earlier in the story. */
function isShownBefore(timeline: Timeline, { index, segment }: LocatedSegment): boolean {
  const id = segment.kind === 'hold' ? segment.snapshotId : segment.toSnapshotId;
  return timeline.segments.slice(0, index).some((earlier) => earlier.kind === 'hold' && earlier.snapshotId === id);
}

/** A typed text is complete at this share of its still's hold, before the line ends. */
const TYPING_SHARE = 0.85;

function typed(frame: ElementFrameState, isTyping: boolean, letters: number): ElementFrameState {
  return isTyping && letters < 1 ? { ...frame, letters } : frame;
}

/** A counting number has reached its value at this share of its still's hold, before the line ends. */
const COUNTING_SHARE = 0.6;

/** A counting stat shows this share of its value, eased as a move is. `progress` is that of the count, over its share of the hold. */
function counting(frame: ElementFrameState, isCounting: boolean, progress: number): ElementFrameState {
  return isCounting && progress < 1 ? { ...frame, counted: easeProgress('settle', progress) } : frame;
}

function cameraAt(project: Project, timeline: Timeline, time: number): Camera {
  const located = locate(timeline, time);
  if (!located) return cameraOrFrame(project.frame, undefined);
  if (located.segment.kind === 'hold') {
    const snapshot = requireSnapshot(project.story, located.segment.snapshotId);
    return cameraOrFrame(project.frame, snapshot.camera);
  }
  const from = requireSnapshot(project.story, located.segment.fromSnapshotId);
  const to = requireSnapshot(project.story, located.segment.toSnapshotId);
  return interpolateCamera(
    cameraOrFrame(project.frame, from.camera),
    cameraOrFrame(project.frame, to.camera),
    located.progress,
    located.segment.ease,
  );
}

function orderedBeats(project: Project): OrderedBeat[] {
  const beats: OrderedBeat[] = [];
  project.story.sceneIds.forEach((sceneId, sceneIndex) => {
    const scene = project.story.scenes[sceneId];
    if (!scene) throw new Error(`Story sceneIds references unknown scene "${sceneId}"`);
    scene.beats.forEach((beat, beatIndex) => {
      requireSnapshot(project.story, beat.snapshotId);
      speechDuration(project.speech, beat.speechSegmentId);
      beats.push({
        sceneId,
        sceneIndex,
        beatIndex,
        beatId: beat.id,
        snapshotId: beat.snapshotId,
        speechSegmentId: beat.speechSegmentId,
      });
    });
  });
  return beats;
}

function holdSegment(beat: OrderedBeat, startSeconds: number, durationSeconds: number): HoldSegment {
  return {
    kind: 'hold',
    snapshotId: beat.snapshotId,
    speechSegmentId: beat.speechSegmentId,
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

function sampleElement(element: Element, state: ElementState | undefined, time: number): ElementFrameState {
  const stroke = isStrokeContent(element.content);
  const frame = frameFromState(element.id, state, stroke);
  if (element.content.kind === 'connector' && element.content.flow === 'forward') {
    return { ...frame, flowPhase: flowPhase(time) };
  }
  return frame;
}

function frameFromState(elementId: string, state: ElementState | undefined, stroke = false): ElementFrameState {
  if (!state) return hiddenFrame(elementId);
  const drawn = (state.draw ?? 1) > 0.001;
  return {
    elementId,
    ...state,
    visible: state.opacity > VISIBLE_OPACITY && (stroke ? drawn : state.width > 0 && state.height > 0),
  };
}

function hiddenFrame(elementId: string): ElementFrameState {
  return { elementId, ...HIDDEN_BOX, visible: false };
}

function requireSnapshot(story: Story, snapshotId: string): Snapshot {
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
