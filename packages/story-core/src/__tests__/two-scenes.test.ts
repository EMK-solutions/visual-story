import { describe, expect, it } from 'vitest';
import { TWO_SCENE_SNAPSHOTS, TWO_SCENE_SPEECH, twoSceneStory } from '../fixtures/two-scenes';
import { interpolateElementState } from '../interpolate';
import { resolveTimeline, speechAt, stateAt } from '../timeline';
import type { ElementState, HoldSegment } from '../types';

function boxes(frame: ReturnType<typeof stateAt>): Record<string, ElementState> {
  const result: Record<string, ElementState> = {};
  for (const element of frame.elements) {
    result[element.elementId] = {
      x: element.x,
      y: element.y,
      width: element.width,
      height: element.height,
      opacity: element.opacity,
    };
  }
  return result;
}

describe('twoSceneStory', () => {
  const project = twoSceneStory();
  const timeline = resolveTimeline(project);
  const overview = project.story.snapshots.find((item) => item.id === TWO_SCENE_SNAPSHOTS.overview);
  const focus = project.story.snapshots.find((item) => item.id === TWO_SCENE_SNAPSHOTS.card2);
  if (!overview || !focus) throw new Error('Missing snapshots');

  it('holds the shared snapshot once at the join', () => {
    const overviewHolds = timeline.segments.filter(
      (segment): segment is HoldSegment =>
        segment.kind === 'hold' && segment.snapshotId === TWO_SCENE_SNAPSHOTS.overview,
    );
    expect(overviewHolds.map((hold) => hold.speechSegmentId)).toEqual([
      TWO_SCENE_SPEECH.overview,
      TWO_SCENE_SPEECH.return,
    ]);
    expect(
      timeline.segments.some(
        (segment) => segment.kind === 'hold' && segment.speechSegmentId === TWO_SCENE_SPEECH.join,
      ),
    ).toBe(false);

    const opening = overviewHolds[0];
    if (!opening) throw new Error('Missing opening overview hold');
    const next = timeline.segments[timeline.segments.indexOf(opening) + 1];
    expect(next).toMatchObject({
      kind: 'transition',
      fromSnapshotId: TWO_SCENE_SNAPSHOTS.overview,
      toSnapshotId: TWO_SCENE_SNAPSHOTS.card2,
      startSeconds: opening.startSeconds + opening.durationSeconds,
    });
  });

  it('keeps the card id on both sides of the zoom and interpolates the midpoint', () => {
    expect(overview.states['card-2']).toBeDefined();
    expect(focus.states['card-2']).toBeDefined();

    const zoom = timeline.segments.find(
      (segment) =>
        segment.kind === 'transition' && segment.toSnapshotId === TWO_SCENE_SNAPSHOTS.card2,
    );
    if (!zoom || zoom.kind !== 'transition') throw new Error('Missing zoom');

    const before = stateAt(project, zoom.startSeconds - 0.1);
    const after = stateAt(project, zoom.startSeconds + zoom.durationSeconds + 0.1);
    expect(before.elements.some((element) => element.elementId === 'card-2' && element.visible)).toBe(
      true,
    );
    expect(after.elements.some((element) => element.elementId === 'card-2' && element.visible)).toBe(
      true,
    );

    const from = overview.states['card-2'];
    const to = focus.states['card-2'];
    if (!from || !to) throw new Error('Missing card-2');
    const mid = boxes(stateAt(project, zoom.startSeconds + zoom.durationSeconds / 2));
    expect(mid['card-2']).toEqual(interpolateElementState(from, to, 0.5));
    expect(mid['card-2']?.x).toBeGreaterThan(Math.min(from.x, to.x));
    expect(mid['card-2']?.x).toBeLessThan(Math.max(from.x, to.x));
    const averageWidth = (from.width + to.width) / 2;
    expect(mid['card-2']?.width).not.toBe(averageWidth);
    expect(Math.abs((mid['card-2']?.width ?? averageWidth) - from.width)).toBeLessThan(
      Math.abs(averageWidth - from.width),
    );
  });

  it('holds the overview again under the return beat speech segment', () => {
    const reuse = timeline.segments.find(
      (segment): segment is HoldSegment =>
        segment.kind === 'hold' && segment.speechSegmentId === TWO_SCENE_SPEECH.return,
    );
    if (!reuse) throw new Error('Missing return hold');
    expect(reuse.snapshotId).toBe(TWO_SCENE_SNAPSHOTS.overview);
    expect(reuse.beatId).toBe('beat-b-return');

    const sample = reuse.startSeconds + reuse.durationSeconds / 2;
    expect(boxes(stateAt(project, sample))).toEqual(overview.states);
    expect(speechAt(project, sample)?.id).toBe(TWO_SCENE_SPEECH.return);
    expect(speechAt(project, sample)?.text).toBe('We come back to the whole picture.');
  });
});
