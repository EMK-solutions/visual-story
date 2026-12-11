import { resolveTimeline } from './timeline';
import type { HoldSegment, Project, SnapshotKind } from './types';

/** One beat on the storyline, with the time its picture is held. */
export interface OutlineBeat {
  beatId: string;
  sceneId: string;
  snapshotId: string;
  title: string;
  kind: SnapshotKind;
  /** Start of the hold. A joined beat reports the hold it shares with the scene before. */
  startSeconds: number;
  durationSeconds: number;
  /** First beat of a scene that keeps the previous scene's last picture. It has no hold of its own. */
  joined: boolean;
  /** Step mode stops here: a key snapshot that is not a join. */
  isStop: boolean;
}

export interface OutlineScene {
  sceneId: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  beats: OutlineBeat[];
}

export interface StorylineOutline {
  durationSeconds: number;
  scenes: OutlineScene[];
  /** Every stop in order. A return to an earlier key snapshot is a stop again. */
  stops: OutlineBeat[];
}

/**
 * The story as the author and the audience read it: scenes, their beats, which
 * beats are key snapshots, and when each picture is held.
 */
export function storylineOutline(project: Project): StorylineOutline {
  const timeline = resolveTimeline(project);
  const holds = new Map<string, HoldSegment>();
  for (const segment of timeline.segments) {
    if (segment.kind === 'hold') holds.set(segment.beatId, segment);
  }
  const snapshots = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  let lastHold: HoldSegment | null = null;
  let sceneStart = 0;

  const scenes = project.story.sceneIds.map((sceneId, sceneIndex): OutlineScene => {
    const scene = project.story.scenes[sceneId];
    const beats = (scene?.beats ?? []).map((beat): OutlineBeat => {
      const hold = holds.get(beat.id);
      const shared = hold ?? lastHold;
      if (hold) lastHold = hold;
      const snapshot = snapshots.get(beat.snapshotId);
      const kind = snapshot?.kind ?? 'key';
      return {
        beatId: beat.id,
        sceneId,
        snapshotId: beat.snapshotId,
        title: snapshot?.title ?? beat.snapshotId,
        kind,
        startSeconds: shared?.startSeconds ?? 0,
        durationSeconds: shared?.durationSeconds ?? 0,
        joined: !hold,
        isStop: !!hold && kind === 'key',
      };
    });
    const last = beats[beats.length - 1];
    const endSeconds = last ? last.startSeconds + last.durationSeconds : sceneStart;
    const outline = {
      sceneId,
      title: scene?.title ?? `Scene ${sceneIndex + 1}`,
      startSeconds: sceneStart,
      endSeconds,
      beats,
    };
    sceneStart = endSeconds;
    return outline;
  });

  return {
    durationSeconds: timeline.durationSeconds,
    scenes,
    stops: scenes.flatMap((scene) => scene.beats.filter((beat) => beat.isStop)),
  };
}

/** A key beat and the interim beats that lead up to it, as the storyboard shows them. */
export interface KeySnapshotGroup {
  key: OutlineBeat;
  /** Interim beats before the key beat, in order; interim beats after a scene's last key beat join that last group. */
  interim: OutlineBeat[];
}

/**
 * Groups a scene's beats by key snapshot: each key beat with the interim beats
 * that animate towards it. A scene with no key beat gives no groups.
 */
export function keySnapshotGroups(scene: OutlineScene): KeySnapshotGroup[] {
  const groups: KeySnapshotGroup[] = [];
  let pending: OutlineBeat[] = [];
  for (const beat of scene.beats) {
    if (beat.kind === 'key') {
      groups.push({ key: beat, interim: pending });
      pending = [];
    } else {
      pending.push(beat);
    }
  }
  const last = groups.at(-1);
  if (last && pending.length > 0) groups[groups.length - 1] = { ...last, interim: [...last.interim, ...pending] };
  return groups;
}

/** Small step inside a hold, so a paused jump lands on the still rather than the move before it. */
const INSIDE_HOLD = 0.05;

/** Playhead time at which step mode rests on a stop. */
export function stopTime(stop: OutlineBeat): number {
  return stop.startSeconds + Math.min(INSIDE_HOLD, stop.durationSeconds / 2);
}

/** The next stop after `timeSeconds`, or null at the end. */
export function nextStop(outline: StorylineOutline, timeSeconds: number): OutlineBeat | null {
  return outline.stops.find((stop) => stopTime(stop) > timeSeconds + 1e-6) ?? null;
}

/**
 * Where ← goes. Held on a stop: the stop before it. Between stops: the last
 * stop passed, so a half-played move returns to the slide it left.
 */
export function previousStop(outline: StorylineOutline, timeSeconds: number): OutlineBeat | null {
  const passed = outline.stops.filter((stop) => stopTime(stop) <= timeSeconds + 1e-6);
  const last = passed[passed.length - 1];
  if (!last) return outline.stops[0] ?? null;
  const holding = timeSeconds < last.startSeconds + last.durationSeconds;
  if (!holding) return last;
  return passed[passed.length - 2] ?? last;
}
