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

const EUROPE: ElementState = { x: 0, y: 0, width: 1920, height: 1080, opacity: 1 };
const FRANCE: ElementState = { x: 0.4, y: 0.5, width: 0.2, height: 0.25, opacity: 1, highlight: 1 };
const CORNER: ElementState = { x: 1600, y: 60, width: 250, height: 200, opacity: 1, highlight: 1, detached: true };
type Ends = [Record<string, ElementState>, Record<string, ElementState>];

/** Two maps and France, from one still to the other in 1 s, from second 2 on. */
function tiltedProject([a, b]: Ends, move: Partial<Project['story']['transitions'][number]> = {}): Project {
  const base = nestedProject(childRel);
  return {
    ...base,
    story: {
      ...base.story,
      elements: [
        { id: 'europe', content: { kind: 'map', map: 'western-europe' } },
        { id: 'fr', parentId: 'europe', content: { kind: 'map-region', region: 'western-europe/FR' } },
        { id: 'world', content: { kind: 'map', map: 'world' } },
      ],
      snapshots: [{ id: 'a', title: 'A', states: a }, { id: 'b', title: 'B', states: b, camera: { x: 480, y: 270, width: 960, height: 540 } }],
      transitions: [{ id: 'move', fromSnapshotId: 'a', toSnapshotId: 'b', durationSeconds: 1, ease: 'glide', ...move }],
    },
  };
}

const MOMENTS = [0.05, 0.3, 0.5, 0.75, 0.95];
/** How far the camera has come, 0 to 1. */
const cameraShare = (project: Project, time: number): number => stateAt(project, time).camera.x / 480;

describe('the tilt of maps in the timeline', () => {
  it('follows the camera and not the window of the map', () => {
    const project = tiltedProject([{ europe: EUROPE }, { europe: { ...EUROPE, dim: 0.7, tilt: 40 } }], { timing: { europe: { start: 0, end: 0.3 } } });
    expect(validateProject(project).ok).toBe(true);
    for (const share of MOMENTS) expect(box(project, 2 + share, 'europe').tilt).toBeCloseTo(40 * cameraShare(project, 2 + share), 6);
    expect(box(project, 2.3, 'europe').dim).toBeCloseTo(0.7);
    expect(box(project, 1, 'europe')).not.toHaveProperty('tilt');
    expect(box(project, 4, 'europe').tilt).toBe(40);
  });

  it('stays while a map comes or goes', () => {
    const faded = { ...EUROPE, opacity: 0 };
    for (const ends of [[{ europe: faded }, { europe: { ...EUROPE, tilt: 40 } }], [{ europe: { ...EUROPE, tilt: 40 } }, { europe: faded }], [{}, { europe: { ...EUROPE, tilt: 40 } }]] as Ends[]) {
      for (const share of MOMENTS) expect(box(tiltedProject(ends), 2 + share, 'europe').tilt).toBeCloseTo(40);
    }
  });

  it('is one for two maps, whatever their windows', () => {
    const project = tiltedProject([{ europe: { ...EUROPE, opacity: 0, tilt: 10 }, world: { ...EUROPE, tilt: 20 } }, { europe: { ...EUROPE, tilt: 50 }, world: { ...EUROPE, opacity: 0 } }], { timing: { world: { start: 0, end: 0.4 } } });
    for (const share of MOMENTS) {
      expect(box(project, 2 + share, 'europe').tilt).toBeCloseTo(20 + 30 * cameraShare(project, 2 + share), 6);
      expect(box(project, 2 + share, 'world').tilt).toBe(box(project, 2 + share, 'europe').tilt);
    }
  });

  it('falls to 0 for a country on its way to a corner, along with the country, and grows on the way back', () => {
    const [on, off] = [{ europe: { ...EUROPE, tilt: 40 }, fr: FRANCE }, { europe: { ...EUROPE, opacity: 0 }, fr: CORNER }];
    const window = { timing: { fr: { start: 0.2, end: 0.8 } } };
    const [there, back] = [tiltedProject([on, off], window), tiltedProject([off, on], window)];
    const way = (project: Project, share: number): number => (box(project, 2 + share, 'fr').x - box(project, 2, 'fr').x) / (box(project, 4, 'fr').x - box(project, 2, 'fr').x);
    for (const share of MOMENTS) {
      expect(box(there, 2 + share, 'fr').tilt).toBeCloseTo(40 * (1 - way(there, share)), 6);
      expect(box(back, 2 + share, 'fr').tilt).toBeCloseTo(40 * way(back, share), 6);
    }
    expect(box(there, 1, 'fr')).not.toHaveProperty('tilt');
    expect(box(there, 2.95, 'europe').tilt).toBeCloseTo(40);
  });

  it('runs backwards when the move does', () => {
    const project = tiltedProject([{ europe: EUROPE }, { europe: { ...EUROPE, tilt: 40 } }]);
    const tiltOf = (from: string, to: string, share: number) => blendSnapshots(project, from, to, share).elements.find(({ elementId }) => elementId === 'europe')!.tilt ?? 0;
    for (const share of MOMENTS) expect(tiltOf('b', 'a', share)).toBeCloseTo(tiltOf('a', 'b', 1 - share), 6);
    expect(tiltOf('b', 'a', 0.05)).toBeGreaterThan(39);
  });
});
