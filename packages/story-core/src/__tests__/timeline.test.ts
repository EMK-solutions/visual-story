import { describe, expect, it } from 'vitest';
import { interpolateElementState } from '../interpolate';
import { loadProject } from '../load';
import { resolveTimeline, snapshotsAt, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project } from '../types';

const first: ElementState = { x: 10, y: 20, width: 100, height: 80, opacity: 1 };
const second: ElementState = { x: 210, y: 70, width: 300, height: 180, opacity: 0.5 };
const ghost: ElementState = { x: 40, y: 40, width: 50, height: 50, opacity: 1 };

function twoSnapshotProject(): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: {
      segments: [
        { id: 's1', text: 'First.', durationSeconds: 2 },
        { id: 's2', text: 'Second.', durationSeconds: 2 },
      ],
    },
    story: {
      id: 'story',
      elements: [
        { id: 'card', content: { kind: 'icon-label', icon: 'star', label: 'Star' } },
        { id: 'ghost', content: { kind: 'icon', icon: 'moon' } },
      ],
      snapshots: [
        { id: 'snap-a', title: 'A', states: { card: first, ghost } },
        { id: 'snap-b', title: 'B', states: { card: second } },
      ],
      sceneIds: ['scene-1'],
      scenes: {
        'scene-1': {
          id: 'scene-1',
          beats: [
            { id: 'beat-1', snapshotId: 'snap-a', speechSegmentId: 's1' },
            { id: 'beat-2', snapshotId: 'snap-b', speechSegmentId: 's2' },
          ],
        },
      },
      transitions: [
        { id: 'move', fromSnapshotId: 'snap-a', toSnapshotId: 'snap-b', durationSeconds: 1 },
      ],
    },
  };
}

describe('resolveTimeline and stateAt', () => {
  it('holds the first box, sits halfway through the transition, and holds the second box', () => {
    const project = twoSnapshotProject();
    const timeline = resolveTimeline(project);

    expect(timeline.segments.map((segment) => segment.kind)).toEqual(['hold', 'transition', 'hold']);
    expect(timeline.durationSeconds).toBe(5);

    const opening = stateAt(project, 1);
    const cardAtOpen = opening.elements.find((element) => element.elementId === 'card');
    expect(cardAtOpen).toMatchObject({ ...first, visible: true });

    const midpoint = stateAt(project, 2.5);
    const cardAtMid = midpoint.elements.find((element) => element.elementId === 'card');
    expect(cardAtMid).toMatchObject({
      ...interpolateElementState(first, second, 0.5),
      visible: true,
    });
    expect(cardAtMid?.x).toBeCloseTo(110);
    expect(cardAtMid?.y).toBeCloseTo(45);
    expect(cardAtMid?.opacity).toBeCloseTo(0.75);
    expect(cardAtMid?.width).toBeLessThan(200);
    expect(cardAtMid?.height).toBeLessThan(130);

    const ending = stateAt(project, 4);
    const cardAtEnd = ending.elements.find((element) => element.elementId === 'card');
    expect(cardAtEnd).toMatchObject({ ...second, visible: true });
  });

  it('hides an element that the snapshot does not include', () => {
    const project = twoSnapshotProject();
    const duringFirstHold = stateAt(project, 0.5);
    const ghostAtStart = duringFirstHold.elements.find((element) => element.elementId === 'ghost');
    expect(ghostAtStart).toMatchObject({ ...ghost, visible: true });

    const duringSecondHold = stateAt(project, 4);
    const ghostAtEnd = duringSecondHold.elements.find((element) => element.elementId === 'ghost');
    expect(ghostAtEnd).toMatchObject({ opacity: 0, visible: false });
  });

  it('eases position before the midpoint and keeps linear constant', () => {
    const quarter = 0.25;
    const settle = interpolateElementState(first, second, quarter, { ease: 'settle' });
    const arrive = interpolateElementState(first, second, quarter, { ease: 'arrive' });
    const depart = interpolateElementState(first, second, quarter, { ease: 'depart' });
    const linear = interpolateElementState(first, second, quarter, { ease: 'linear' });

    expect(linear.x).toBeCloseTo(60);
    expect(settle.x).toBeCloseTo(22.5);
    expect(arrive.x).toBeGreaterThan(linear.x);
    expect(depart.x).toBeLessThan(settle.x);
    expect(settle.x).toBeLessThan(linear.x);
  });

  it('bends an arc off the straight line and meets the ends', () => {
    const mid = interpolateElementState(first, second, 0.5, { ease: 'linear', path: 'arc' });
    expect(mid.x).toBeCloseTo(106);
    expect(mid.y).toBeCloseTo(61);
    const end = interpolateElementState(first, second, 1, { ease: 'settle', path: 'arc' });
    expect(end).toMatchObject(second);
  });

  it('names the stills a frame is drawn from: one held, two in a move', () => {
    const project = twoSnapshotProject();
    const { segments } = resolveTimeline(project);
    const move = segments.find((segment) => segment.kind === 'transition')!;
    const ids = (seconds: number): string[] => snapshotsAt(project, seconds).map(({ id }) => id);
    expect(ids(0)).toHaveLength(1);
    expect(ids(move.startSeconds + move.durationSeconds / 2)).toHaveLength(2);
  });

  it('loads the same timeline from JSON', () => {
    const project = twoSnapshotProject();
    const restored = loadProject(JSON.stringify(project));
    expect(stateAt(restored, 2.5)).toEqual(stateAt(project, 2.5));
  });
});
