import { expect } from 'vitest';
import { resolveTimeline, stateAt } from '../timeline';
import type { Camera, ElementState, Project, TransitionSegment } from '../types';

type Box = Pick<ElementState, 'x' | 'y' | 'width' | 'height'>;

/** A world box as shares of the view: where it is on the frame. */
export function onFrame(box: Box, camera: Camera): Box {
  return { x: (box.x - camera.x) / camera.width, y: (box.y - camera.y) / camera.height, width: box.width / camera.width, height: box.height / camera.height };
}

/** The move into a snapshot, at its first occurrence or a later one. */
export function moveInto(project: Project, snapshotId: string, occurrence = 0): TransitionSegment {
  const moves = resolveTimeline(project).segments.filter((segment): segment is TransitionSegment => segment.kind === 'transition' && segment.toSnapshotId === snapshotId);
  return moves[occurrence] as TransitionSegment;
}

/** The frame at a share of a move. */
export function during(project: Project, move: TransitionSegment, share: number): { camera: Camera; box: (id: string) => ElementState } {
  const frame = stateAt(project, move.startSeconds + move.durationSeconds * Math.min(share, 1 - 1e-9));
  return { camera: frame.camera, box: (id) => frame.elements.find((each) => each.elementId === id) as unknown as ElementState };
}

/** The element stands still on the frame during the whole move. */
export function standsStill(project: Project, move: TransitionSegment, id: string): void {
  const at = (share: number) => {
    const { camera, box } = during(project, move, share);
    return onFrame(box(id), camera);
  };
  const start = at(0);
  for (const share of [0.25, 0.5, 0.75, 1]) {
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(at(share)[side], `${id} ${side} at ${share}`).toBeCloseTo(start[side], 5);
  }
}

/** Seconds from the start of the move into a snapshot to the first spoken word. */
export function silenceFrom(project: Project, snapshotId: string): number {
  const { segments } = resolveTimeline(project);
  const first = segments.findIndex((segment) => segment.kind === 'transition' && segment.toSnapshotId === snapshotId);
  const spoken = segments.slice(first).find((segment) => segment.kind === 'hold' && project.speech.segments.some(({ id, text }) => id === segment.speechSegmentId && text !== ''));
  return (spoken?.startSeconds ?? Number.NaN) - (segments[first]?.startSeconds ?? 0);
}
