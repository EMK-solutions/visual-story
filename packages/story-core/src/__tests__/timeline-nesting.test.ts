import { describe, expect, it } from 'vitest';
import { blendSnapshots, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project } from '../types';
import { validateProject } from '../validate';

const groupA: ElementState = { x: 100, y: 100, width: 800, height: 400, opacity: 1 };
const groupB: ElementState = { x: 900, y: 500, width: 400, height: 200, opacity: 1 };
const childRel: ElementState = { x: 0.25, y: 0.5, width: 0.5, height: 0.25, opacity: 1 };
const flown: ElementState = { x: 1500, y: 50, width: 300, height: 300, opacity: 1, detached: true };

function nestedProject(childAtEnd: ElementState, groupEnd: ElementState = groupB): Project {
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
        { id: 'group', content: { kind: 'group' } },
        { id: 'child', parentId: 'group', content: { kind: 'icon', icon: 'lucide:star' } },
      ],
      snapshots: [
        { id: 'a', title: 'A', states: { group: groupA, child: childRel } },
        { id: 'b', title: 'B', states: { group: groupEnd, child: childAtEnd } },
      ],
      sceneIds: ['scene'],
      scenes: {
        scene: {
          id: 'scene',
          beats: [
            { id: 'beat-1', snapshotId: 'a', speechSegmentId: 's1' },
            { id: 'beat-2', snapshotId: 'b', speechSegmentId: 's2' },
          ],
        },
      },
      transitions: [{ id: 'move', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: 1, ease: 'linear' }],
    },
  };
}

function box(project: Project, time: number, id: string) {
  const found = stateAt(project, time).elements.find((item) => item.elementId === id);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

function fractionInside(child: ElementState, parent: ElementState) {
  return {
    x: (child.x - parent.x) / parent.width,
    y: (child.y - parent.y) / parent.height,
    width: child.width / parent.width,
    height: child.height / parent.height,
  };
}

describe('nested elements in the timeline', () => {
  it('is a valid project', () => {
    expect(validateProject(nestedProject(childRel)).ok).toBe(true);
  });

  it('keeps an attached child at the same spot in its parent through a move', () => {
    const project = nestedProject(childRel);
    for (const time of [1, 2.25, 2.5, 2.75, 4]) {
      const fraction = fractionInside(box(project, time, 'child'), box(project, time, 'group'));
      expect(fraction.x).toBeCloseTo(0.25);
      expect(fraction.y).toBeCloseTo(0.5);
      expect(fraction.width).toBeCloseTo(0.5);
      expect(fraction.height).toBeCloseTo(0.25);
    }
    expect(box(project, 1, 'child')).toMatchObject({ x: 300, y: 300, width: 400, height: 100, visible: true });
  });

  it('carries the parent opacity to the child', () => {
    const project = nestedProject(childRel, { ...groupB, opacity: 0 });
    const mid = box(project, 2.5, 'child');
    expect(mid.opacity).toBeCloseTo(box(project, 2.5, 'group').opacity);
    expect(box(project, 4, 'child').visible).toBe(false);
  });

  it('interpolates in world space when the child is detached at one end', () => {
    const project = nestedProject(flown);
    const start = box(project, 1, 'child');
    const end = box(project, 4, 'child');
    expect(end).toMatchObject({ x: 1500, y: 50, width: 300, height: 300 });
    expect(end).not.toHaveProperty('detached');
    const mid = box(project, 2.5, 'child');
    expect(mid.x).toBeCloseTo((start.x + end.x) / 2);
    expect(mid.y).toBeCloseTo((start.y + end.y) / 2);
  });

  it('gives the same picture from blendSnapshots as from stateAt', () => {
    const project = nestedProject(childRel);
    const blended = blendSnapshots(project, 'a', 'b', 0.5).elements.find((item) => item.elementId === 'child');
    const timed = box(project, 2.5, 'child');
    expect(blended?.x).toBeCloseTo(timed.x);
    expect(blended?.width).toBeCloseTo(timed.width);
  });
});
