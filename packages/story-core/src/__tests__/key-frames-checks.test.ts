import { describe, expect, it } from 'vitest';
import { assembleKeyFrames } from '../key-frames/assemble';
import { keyFrameFaults } from '../key-frames/checks';
import { readKeyFramesAnswer } from '../key-frames/read';
import type { Project } from '../types';

type Json = Record<string, unknown>;

const segments = [
  { id: 's1', text: 'One.' },
  { id: 's2', text: 'Two.' },
];
const CITY = { x: 0, y: 0, width: 1920, height: 1080 };
const box = (x: number, y: number, opacity = 1, size = 200) => ({ x, y, width: size, height: size, opacity });
const icon = (id: string) => ({ id, content: { kind: 'icon', icon: 'lucide:store', shape: 'circle' } });
const sales = { id: 'sales', content: { kind: 'stat', value: 40, label: 'units', sizedBy: 'box' } };

/** A shop at the left, one at the right, the figure in the middle: all seen. */
const FIRST: Json = { left: box(300, 440), right: box(1420, 440), sales: { x: 760, y: 340, width: 400, height: 400, opacity: 1 } };

interface Frame {
  states?: Json;
  camera?: Json;
  hint?: Json;
}

/** Two frames p1 → p2: p1 shows `FIRST` under `first.camera` (none: the whole frame), p2 as given. */
function storyboard(second: Frame, first: Frame = {}, keyVisuals: Json[] = [{ id: 'left', name: 'Left shop', role: 'The first.', elementId: 'left' }]): Json {
  return {
    keyVisuals,
    elements: [icon('left'), icon('right'), sales],
    snapshots: [
      { id: 'p1', title: 'One', states: first.states ?? FIRST, ...(first.camera ? { camera: first.camera } : {}) },
      { id: 'p2', title: 'Two', states: second.states ?? FIRST, ...(second.camera ? { camera: second.camera } : {}), ...(second.hint ? { hint: second.hint } : {}) },
    ],
    scenes: [{ id: 'main', title: 'Main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] }],
  };
}

const hint = (moves: string[], keeps: string[] = []): Json => ({ moves, text: 'The move.', keeps });

/** The frame faults of an answer, assembled (the assembly must build a project). */
function frameFaults(answer: Json): string[] {
  const { project } = assembleKeyFrames(answer, segments, 'checks');
  if (project === null) throw new Error('no project');
  return keyFrameFaults(project as Project, readKeyFramesAnswer(answer));
}

const CLOSE_LEFT = { x: -80, y: 270, width: 960, height: 540 };
const CLOSE_RIGHT = { x: 1040, y: 270, width: 960, height: 540 };

describe('keyFrameFaults: key visuals', () => {
  it('names a key visual seen in one frame only, with the count', () => {
    const states = { ...FIRST, left: box(300, 440, 0) };
    expect(frameFaults(storyboard({ states, hint: hint(['move']) }))).toEqual([
      'Key visual "left" (element "left") is seen in 1 key frame(s): a key visual recurs in at least two. Show it again, or name another element.',
    ]);
  });

  it('gives none for a key visual seen in both frames', () => {
    expect(frameFaults(storyboard({ hint: hint(['move']) }))).toEqual([]);
  });
});

describe('keyFrameFaults: keeps', () => {
  it('names an id that is no element, one not seen before and one not seen after', () => {
    const first = { states: { ...FIRST, right: box(1420, 440, 0) } };
    const second = { states: { ...FIRST, sales: { x: 760, y: 340, width: 400, height: 400, opacity: 0 } }, hint: hint(['move'], ['ghost', 'right', 'sales']) };
    expect(frameFaults(storyboard(second, first))).toEqual([
      'Key frame "p2": its hint keeps "ghost", which is no element.',
      'Key frame "p2": its hint keeps "right", which is not seen in "p1".',
      'Key frame "p2": its hint keeps "sales", which is not seen in "p2".',
    ]);
  });
});

describe('keyFrameFaults: camera words', () => {
  const zoomIn = 'Key frame "p2": "zoom-in" needs a closer camera than "p1" (a smaller "camera" width).';
  const zoomOut = 'Key frame "p2": "zoom-out" needs a wider camera than "p1" (a larger "camera" width).';
  const pan = 'Key frame "p2": "pan" moves the camera sideways at the same size; give "p2" a camera of the same width as "p1", in another place.';

  it('names zoom-in with the same camera', () => {
    expect(frameFaults(storyboard({ camera: CITY, hint: hint(['zoom-in']) }))).toEqual([zoomIn]);
  });

  it('gives none for zoom-in from no camera (1920) to 960', () => {
    expect(frameFaults(storyboard({ camera: CLOSE_LEFT, hint: hint(['zoom-in']) }))).toEqual([]);
  });

  it('names zoom-out with a smaller camera', () => {
    expect(frameFaults(storyboard({ camera: CLOSE_LEFT, hint: hint(['zoom-out']) }))).toEqual([zoomOut]);
  });

  it('names pan with another width, and pan without a shift', () => {
    expect(frameFaults(storyboard({ camera: CLOSE_LEFT, hint: hint(['pan']) }))).toEqual([pan]);
    expect(frameFaults(storyboard({ camera: CLOSE_LEFT, hint: hint(['pan']) }, { camera: CLOSE_LEFT }))).toEqual([pan]);
  });

  it('gives none for pan at the same width elsewhere', () => {
    expect(frameFaults(storyboard({ camera: CLOSE_RIGHT, hint: hint(['pan']) }, { camera: CLOSE_LEFT }))).toEqual([]);
  });

  it('checks no camera and no count for a frame without a hint', () => {
    const answer = storyboard({ camera: CITY });
    expect(readKeyFramesAnswer(answer).faults).toHaveLength(1);
    expect(frameFaults(answer)).toEqual([]);
  });
});

describe('keyFrameFaults: count', () => {
  const countFault = 'Key frame "p2": "count" needs a figure that changes its "value" from "p1", or one with "counting": true.';
  const withSales = (extra: Json): Json => ({ ...FIRST, sales: { x: 760, y: 340, width: 400, height: 400, opacity: 1, ...extra } });

  it('names count without a change', () => {
    expect(frameFaults(storyboard({ hint: hint(['count']) }))).toEqual([countFault]);
  });

  it('gives none with a changed value, or with counting', () => {
    expect(frameFaults(storyboard({ states: withSales({ value: 90 }), hint: hint(['count']) }))).toEqual([]);
    expect(frameFaults(storyboard({ states: withSales({ counting: true }), hint: hint(['count']) }))).toEqual([]);
  });
});

describe('keyFrameFaults: several words', () => {
  it('checks each word present', () => {
    expect(frameFaults(storyboard({ hint: hint(['move', 'count']) }))).toEqual([
      'Key frame "p2": "count" needs a figure that changes its "value" from "p1", or one with "counting": true.',
    ]);
    expect(frameFaults(storyboard({ camera: CITY, hint: hint(['zoom-in', 'build']) }))).toEqual([
      'Key frame "p2": "zoom-in" needs a closer camera than "p1" (a smaller "camera" width).',
    ]);
    expect(frameFaults(storyboard({ hint: hint(['zoom-out', 'count']) }))).toEqual([
      'Key frame "p2": "zoom-out" needs a wider camera than "p1" (a larger "camera" width).',
      'Key frame "p2": "count" needs a figure that changes its "value" from "p1", or one with "counting": true.',
    ]);
    expect(frameFaults(storyboard({ camera: CITY, hint: hint(['move', 'build']) }))).toEqual([]);
  });
});
