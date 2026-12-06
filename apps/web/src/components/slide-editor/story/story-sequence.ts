import {
  blendSnapshots,
  projectDuration,
  resolveTimeline,
  type FrameState,
  type Project,
  type Snapshot,
} from '@visual-flow/story-core';
import { allStoryIds, storyDemo, storyGroup, type StoryDemoId } from './story-demos';

/** Move between the last frame of one story and the first frame of the next. */
export const BRIDGE_SECONDS = 1.15;

export type PlayScope = 'story' | 'group' | 'all';

export interface StorySpan {
  storyId: StoryDemoId;
  label: string;
  start: number;
  duration: number;
  /** Seconds after this story, before the next one. Zero when nothing follows. */
  bridge: number;
}

export interface Sequence {
  total: number;
  spans: StorySpan[];
}

export function scopeStoryIds(scope: PlayScope, storyId: StoryDemoId): StoryDemoId[] {
  if (scope === 'all') return allStoryIds();
  if (scope === 'group') return [...(storyGroup(storyId)?.storyIds ?? [storyId])];
  return [storyId];
}

export function buildSequence(ids: readonly StoryDemoId[]): Sequence {
  let cursor = 0;
  const spans: StorySpan[] = ids.map((id, index) => {
    const demo = storyDemo(id);
    const duration = projectDuration(demo.project);
    const next = ids[index + 1];
    const bridge = next && snapshotsDiffer(demo.project, storyDemo(next).project) ? BRIDGE_SECONDS : 0;
    const span = { storyId: id, label: demo.label, start: cursor, duration, bridge };
    cursor += duration + bridge;
    return span;
  });
  return { total: cursor, spans };
}

export function sequenceTime(sequence: Sequence, storyId: StoryDemoId, localSeconds: number, bridgeProgress: number | null): number {
  const span = sequence.spans.find((item) => item.storyId === storyId);
  if (!span) return localSeconds;
  if (bridgeProgress != null) return span.start + span.duration + bridgeProgress * span.bridge;
  return span.start + Math.min(Math.max(localSeconds, 0), span.duration);
}

export type SequenceHit =
  | { kind: 'story'; storyId: StoryDemoId; local: number }
  | { kind: 'bridge'; from: StoryDemoId; to: StoryDemoId; progress: number };

export function locateSequence(sequence: Sequence, time: number): SequenceHit | null {
  if (sequence.spans.length === 0) return null;
  const clamped = Math.min(Math.max(time, 0), sequence.total);
  for (const span of sequence.spans) {
    const storyEnd = span.start + span.duration;
    const bridgeEnd = storyEnd + span.bridge;
    if (clamped <= storyEnd || span === sequence.spans[sequence.spans.length - 1]) {
      return { kind: 'story', storyId: span.storyId, local: Math.min(span.duration, Math.max(0, clamped - span.start)) };
    }
    if (clamped < bridgeEnd) {
      const next = sequence.spans[sequence.spans.indexOf(span) + 1];
      if (!next) return { kind: 'story', storyId: span.storyId, local: span.duration };
      return { kind: 'bridge', from: span.storyId, to: next.storyId, progress: (clamped - storyEnd) / span.bridge };
    }
  }
  const last = sequence.spans[sequence.spans.length - 1];
  return last ? { kind: 'story', storyId: last.storyId, local: last.duration } : null;
}

export function nextStory(scope: PlayScope, storyId: StoryDemoId): StoryDemoId | null {
  const ids = scopeStoryIds(scope, storyId);
  const index = ids.indexOf(storyId);
  if (index < 0) return null;
  return ids[index + 1] ?? null;
}

export function bridgeProject(from: Project, to: Project): Project | null {
  const fromSnap = lastBeatSnapshot(from);
  const toSnap = firstBeatSnapshot(to);
  if (!fromSnap || !toSnap || fromSnap.id === toSnap.id) return null;
  const elements = new Map(from.story.elements.map((element) => [element.id, element]));
  to.story.elements.forEach((element) => elements.set(element.id, element));
  return {
    ...to,
    story: {
      ...to.story,
      id: `${from.story.id}__${to.story.id}`,
      elements: [...elements.values()],
      snapshots: [fromSnap, toSnap],
      transitions: [
        {
          id: 'bridge',
          fromSnapshotId: fromSnap.id,
          toSnapshotId: toSnap.id,
          durationSeconds: BRIDGE_SECONDS,
          ease: 'settle',
          path: 'straight',
        },
      ],
      sceneIds: [],
      scenes: {},
      menu: undefined,
    },
  };
}

export function bridgeFrame(from: Project, to: Project, progress: number): { project: Project; frame: FrameState } | null {
  const project = bridgeProject(from, to);
  const fromSnap = project?.story.snapshots[0];
  const toSnap = project?.story.snapshots[1];
  if (!project || !fromSnap || !toSnap) return null;
  return { project, frame: blendSnapshots(project, fromSnap.id, toSnap.id, progress) };
}

export function storyMarks(project: Project): Array<{ id: string; label: string; start: number; duration: number }> {
  const timeline = resolveTimeline(project);
  return timeline.segments.map((segment) => {
    if (segment.kind === 'hold') {
      const title = project.story.snapshots.find((snapshot) => snapshot.id === segment.snapshotId)?.title ?? segment.snapshotId;
      return { id: segment.beatId, label: title, start: segment.startSeconds, duration: segment.durationSeconds };
    }
    return { id: segment.transitionId, label: '', start: segment.startSeconds, duration: segment.durationSeconds };
  });
}

function snapshotsDiffer(from: Project, to: Project): boolean {
  const left = lastBeatSnapshot(from);
  const right = firstBeatSnapshot(to);
  return !!left && !!right && left.id !== right.id;
}

function firstBeatSnapshot(project: Project): Snapshot | undefined {
  return beatSnapshots(project)[0];
}

function lastBeatSnapshot(project: Project): Snapshot | undefined {
  const beats = beatSnapshots(project);
  return beats[beats.length - 1];
}

function beatSnapshots(project: Project): Snapshot[] {
  return project.story.sceneIds.flatMap((sceneId) => {
    const scene = project.story.scenes[sceneId];
    if (!scene) return [];
    return scene.beats.flatMap((beat) => {
      const snapshot = project.story.snapshots.find((item) => item.id === beat.snapshotId);
      return snapshot ? [snapshot] : [];
    });
  });
}
