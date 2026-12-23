import { describe, expect, it } from 'vitest';
import type { Staging } from '../staging/types';
import { viewOf } from '../staging/viewport';
import { blendSnapshots, momentAt, resolveTimeline, stateAt } from '../timeline';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Camera, type Element, type ElementState, type Frame, type FrameState, type Project, type Snapshot, type Transition } from '../types';

const HOLD = 2;
const MOVE = 1;
const SHARES = Array.from({ length: 21 }, (_, index) => index / 20);

const BESIDE: Staging = { kind: 'beside', side: 'left' };
const STACKED: Staging = { kind: 'stacked', speaker: 'bottom' };
const SPEAKER: Staging = { kind: 'speaker' };

const box = (x: number, y: number, width: number, height: number): ElementState => ({ x, y, width, height, opacity: 1 });
const text = (id: string, extra: Partial<Element> = {}): Element => ({ id, content: { kind: 'text', text: 'Quarterly review', style: 'title' }, ...extra });

interface Picture {
  id: string;
  staging?: Staging;
  camera?: Camera;
  states?: Record<string, ElementState>;
}

interface Options {
  elements?: Element[];
  frame?: Frame;
  move?: Partial<Transition>;
}

function story(pictures: Picture[], { elements = [], frame = DEMO_FRAME, move = {} }: Options = {}): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: [{ id: 's', text: 'Words.', durationSeconds: HOLD }] },
    story: {
      id: 'staged',
      elements,
      snapshots: pictures.map((picture) => ({ title: picture.id, states: {}, ...picture })),
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: pictures.map(({ id }) => ({ id: `b-${id}`, snapshotId: id, speechSegmentId: 's' })) } },
      transitions: pictures.slice(1).map(({ id }, index) => ({ id: `t${index + 1}`, fromSnapshotId: pictures[index]!.id, toSnapshotId: id, durationSeconds: MOVE, ...move })),
    },
  };
}

function snapshotOf(project: Project, id: string): Snapshot {
  const snapshot = project.story.snapshots.find((each) => each.id === id);
  if (!snapshot) throw new Error(`missing ${id}`);
  return snapshot;
}

function moveTime(project: Project, share: number, index = 0): number {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition')[index];
  if (!move) throw new Error('no move');
  return move.startSeconds + move.durationSeconds * share;
}

const during = (project: Project, index = 0): FrameState[] => SHARES.map((share) => stateAt(project, moveTime(project, share, index)));

const scaleOf = ({ viewport, camera }: FrameState): number => viewport.width / camera.width;

function stateOf(frame: FrameState, id: string): ElementState {
  const state = frame.elements.find(({ elementId }) => elementId === id);
  if (!state) throw new Error(`missing ${id}`);
  return state;
}

/** An element's box in pixels from the top left of the viewport. */
function inViewport(frame: FrameState, id: string): Pick<ElementState, 'x' | 'y' | 'width' | 'height'> {
  const [state, scale] = [stateOf(frame, id), scaleOf(frame)];
  return { x: (state.x - frame.camera.x) * scale, y: (state.y - frame.camera.y) * scale, width: state.width * scale, height: state.height * scale };
}

function expectBox(actual: Pick<ElementState, 'x' | 'y' | 'width' | 'height'>, expected: Pick<ElementState, 'x' | 'y' | 'width' | 'height'>): void {
  for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(actual[side] - expected[side]), side).toBeLessThan(1e-6);
}

/** Pixels of a viewport as world units under a camera. */
const placed = (seen: ElementState, camera: Camera, scale: number): ElementState => ({ ...seen, x: camera.x + seen.x / scale, y: camera.y + seen.y / scale, width: seen.width / scale, height: seen.height / scale });

describe('a move between two layouts', () => {
  const zoomed: Camera = { x: 200, y: 100, width: 576, height: 540 };
  const closer = story([{ id: 'content' }, { id: 'beside', staging: BESIDE, camera: zoomed }]);

  it('keeps the camera in the shape of the viewport', () => {
    for (const { camera, viewport } of during(closer)) expect(Math.abs(camera.height / camera.width - viewport.height / viewport.width)).toBeLessThan(1e-9);
  });

  it('changes its scale one way only', () => {
    const scales = during(closer).map(scaleOf);
    scales.slice(1).forEach((scale, index) => expect(scale).toBeGreaterThanOrEqual(scales[index]!));
    expect(scales[0]).toBe(1);
    expect(scales.at(-1)).toBe(2);
  });

  it('stays at scale 1 without cameras', () => {
    for (const frame of during(story([{ id: 'content' }, { id: 'beside', staging: BESIDE }]))) {
      expect(scaleOf(frame)).toBe(1);
      expect(frame.camera.height).toBe(1080);
    }
  });

  it('starts and ends at the views of its two pictures', () => {
    for (const [share, id] of [[0, 'content'], [1, 'beside']] as const) {
      const { viewport, camera } = blendSnapshots(closer, 'content', 'beside', share);
      expect({ viewport, camera }).toEqual(viewOf(closer, snapshotOf(closer, id)));
    }
    const { viewport, camera } = stateAt(closer, moveTime(closer, 0));
    expect({ viewport, camera }).toEqual(viewOf(closer, snapshotOf(closer, 'content')));
  });

  it('moves the viewport from the one place to the other', () => {
    const { viewport } = stateAt(closer, moveTime(closer, 0.5));
    expect(viewport).toEqual({ x: 384, y: 0, width: 1536, height: 1080 });
  });

  it.each(['settle', 'arrive', 'depart', 'linear', 'glide'] as const)('never lets a title of the full width reach over the edge (%s)', (ease) => {
    const project = story(
      [
        { id: 'content', states: { title: box(80, 40, 1760, 110) } },
        { id: 'beside', staging: BESIDE, states: { title: box(80, 40, 992, 110) } },
      ],
      { elements: [text('title')], move: { ease } },
    );
    for (const frame of during(project)) {
      const { x, width } = inViewport(frame, 'title');
      expect(x + width).toBeLessThanOrEqual(frame.viewport.width - 80 + 1e-6);
    }
  });

  it('leaves the size behind the place as before when the viewport keeps its size', () => {
    const states = [{ title: box(80, 40, 1760, 110) }, { title: box(80, 40, 992, 110) }] as const;
    const plain = story([{ id: 'a', states: states[0] }, { id: 'b', states: states[1] }], { elements: [text('title')] });
    const sides = story([{ id: 'a', staging: BESIDE, states: states[0] }, { id: 'b', staging: { kind: 'beside', side: 'right' }, states: states[1] }], { elements: [text('title')] });
    for (const share of SHARES) {
      expect(stateOf(stateAt(sides, moveTime(sides, share)), 'title')).toEqual(stateOf(stateAt(plain, moveTime(plain, share)), 'title'));
    }
  });
});

describe('an element anchored to the view while the viewport changes its size', () => {
  const header = box(60, 40, 960, 110);
  const panel = box(60, 40, 960, 200);
  const camera: Camera = { x: 270, y: 300, width: 540, height: 960 };

  it.each([
    ['without a zoom', undefined],
    ['with a zoom', camera],
  ] as const)('keeps its height and its place from the top, stacked to content %s', (_name, close) => {
    const states = { header: close ? placed(header, close, 2) : header };
    const project = story([{ id: 'stacked', staging: STACKED, states: { header } }, { id: 'content', states, ...(close ? { camera: close } : {}) }], {
      elements: [text('header', { anchor: 'view' })],
      frame: VERTICAL_FRAME,
    });
    for (const frame of during(project)) expectBox(inViewport(frame, 'header'), header);
  });

  it('keeps the height of a header inside an anchored panel', () => {
    const inside = { x: 0.05, y: 0.1, width: 0.9, height: 0.4 };
    const project = story(
      [
        { id: 'stacked', staging: STACKED, states: { panel, header: { ...inside, opacity: 1 } } },
        { id: 'content', camera, states: { panel: placed(panel, camera, 2), header: { ...inside, opacity: 1 } } },
      ],
      { elements: [{ id: 'panel', content: { kind: 'plate' }, anchor: 'view' }, text('header', { parentId: 'panel' })], frame: VERTICAL_FRAME },
    );
    for (const frame of during(project)) {
      expectBox(inViewport(frame, 'panel'), panel);
      expectBox(inViewport(frame, 'header'), { x: 108, y: 60, width: 864, height: 80 });
    }
  });
});

describe('a move to or from a picture that the speaker fills', () => {
  const zoomed: Camera = { x: 200, y: 100, width: 576, height: 540 };
  const project = story([{ id: 'beside', staging: BESIDE, camera: zoomed }, { id: 'speaker', staging: SPEAKER }, { id: 'content' }]);

  it('stands still in the view of the other end', () => {
    for (const { viewport, camera } of during(project, 0)) expect({ viewport, camera }).toEqual(viewOf(project, snapshotOf(project, 'beside')));
    for (const { viewport, camera } of during(project, 1)) expect({ viewport, camera }).toEqual(viewOf(project, snapshotOf(project, 'content')));
  });

  it('stands still in the view of the first between two of them', () => {
    const two = story([{ id: 'beside', staging: BESIDE }, { id: 'one', staging: SPEAKER }, { id: 'two', staging: SPEAKER }, { id: 'content' }]);
    for (const { viewport } of during(two, 1)) expect(viewport).toEqual({ x: 768, y: 0, width: 1152, height: 1080 });
  });
});

describe('the other ways through a change of layout', () => {
  const states = [{ title: box(80, 40, 1760, 110) }, { title: box(80, 40, 992, 110) }] as const;
  const pictures: Picture[] = [
    { id: 'content', states: states[0] },
    { id: 'beside', staging: BESIDE, camera: { x: 0, y: 0, width: 576, height: 540 }, states: states[1] },
  ];

  it('plays backwards as it plays forwards', () => {
    const project = story(pictures, { elements: [text('title')], move: { ease: 'arrive' } });
    for (const share of [0, 0.25, 0.5, 0.9, 1]) {
      expect(blendSnapshots(project, 'beside', 'content', share)).toEqual(blendSnapshots(project, 'content', 'beside', 1 - share));
    }
  });

  it('cuts to the new layout in a move of 0 seconds', () => {
    const project = story(pictures, { elements: [text('title')], move: { durationSeconds: 0 } });
    expect(stateAt(project, HOLD - 0.001).viewport.width).toBe(1920);
    expect(stateAt(project, HOLD).viewport).toEqual({ x: 768, y: 0, width: 1152, height: 1080 });
  });

  it('passes through the layout of a picture on the way', () => {
    const project = story([{ id: 'content' }, { id: 'right', staging: { kind: 'beside', side: 'right' } }]);
    const value: Project = {
      ...project,
      story: {
        ...project.story,
        snapshots: [...project.story.snapshots, { id: 'way', title: 'Way', staging: { kind: 'beside', side: 'left', share: 70 }, states: {} }],
        transitions: project.story.transitions.map((move) => ({ ...move, via: [{ snapshotId: 'way', durationSeconds: 1 }] })),
      },
    };
    expect(stateAt(value, HOLD + 1).viewport).toEqual({ x: 576, y: 0, width: 1344, height: 1080 });
    expect(stateAt(value, HOLD + 0.5).viewport.width).toBe((1920 + 1344) / 2);
    expect(stateAt(value, HOLD + 2).viewport).toEqual({ x: 0, y: 0, width: 1152, height: 1080 });
  });

  it('gives the whole output for a story without pictures', () => {
    const { camera, viewport } = stateAt(story([]), 0);
    expect([camera, viewport]).toEqual([{ x: 0, y: 0, width: 1920, height: 1080 }, { x: 0, y: 0, width: 1920, height: 1080 }]);
  });
});

describe('momentAt', () => {
  const project = story([{ id: 'one' }, { id: 'two' }], { move: { ease: 'arrive' } });

  it('is the still that is held', () => {
    expect(momentAt(project, 0)).toMatchObject({ kind: 'hold', snapshot: { id: 'one' } });
    expect(momentAt(project, HOLD + MOVE + 1)).toMatchObject({ kind: 'hold', snapshot: { id: 'two' } });
    expect(momentAt(project, 1000)).toMatchObject({ kind: 'hold', snapshot: { id: 'two' } });
  });

  it('is a move with its eased share', () => {
    expect(momentAt(project, HOLD + 0.5)).toMatchObject({ kind: 'move', from: { id: 'one' }, to: { id: 'two' }, share: 0.875 });
  });

  it('is null without segments', () => {
    expect(momentAt(story([]), 0)).toBeNull();
  });
});
