import { assertFrameParents } from './frames';
import { interpolateElementState } from './interpolate';
import type {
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
  Transition,
  TransitionSegment,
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
      segments.push(transitionSegment(transition, time));
      time += transition.durationSeconds;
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

/** Every story element's box at `timeSeconds`. Elements missing from the still are hidden. */
export function stateAt(project: Project, timeSeconds: number): FrameState {
  const timeline = resolveTimeline(project);
  const time = clampTime(timeSeconds, timeline.durationSeconds);
  const elements = boxesAt(project, timeline, time);
  return { timeSeconds: time, elements };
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
    return project.story.elements.map((element) =>
      frameFromState(element.id, snapshot.states[element.id]),
    );
  }

  const segment = located.segment;
  const from = requireSnapshot(project.story, segment.fromSnapshotId);
  const to = requireSnapshot(project.story, segment.toSnapshotId);
  return project.story.elements.map((element) => {
    const fromState = from.states[element.id];
    const toState = to.states[element.id];
    if (!fromState && !toState) return hiddenFrame(element.id);
    const interpolated = interpolateElementState(
      fromState ?? hiddenLike(toState),
      toState ?? hiddenLike(fromState),
      located.progress,
      { ease: segment.ease, path: segment.path },
    );
    return frameFromState(element.id, interpolated);
  });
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
    if (time < end || (isLast && time <= end)) {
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

function frameFromState(elementId: string, state: ElementState | undefined): ElementFrameState {
  if (!state) return hiddenFrame(elementId);
  return {
    elementId,
    ...state,
    visible: state.opacity > VISIBLE_OPACITY && state.width > 0 && state.height > 0,
  };
}

function hiddenFrame(elementId: string): ElementFrameState {
  return { elementId, ...HIDDEN_BOX, visible: false };
}

function hiddenLike(state: ElementState | undefined): ElementState {
  if (!state) return HIDDEN_BOX;
  return { ...state, opacity: 0 };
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
  if (!Number.isFinite(segment.durationSeconds) || segment.durationSeconds < 0) {
    throw new Error(`Speech segment "${segmentId}" has an invalid duration`);
  }
  return segment.durationSeconds;
}

function findSpeech(speech: Speech, segmentId: string): SpeechSegment | null {
  return speech.segments.find((segment) => segment.id === segmentId) ?? null;
}

function clampTime(time: number, duration: number): number {
  if (!Number.isFinite(time) || time < 0) return 0;
  if (time > duration) return duration;
  return time;
}
