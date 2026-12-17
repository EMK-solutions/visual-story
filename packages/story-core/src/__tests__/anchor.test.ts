import { describe, expect, it } from 'vitest';
import { fromView, toView } from '../anchor';
import { parseProject } from '../load';
import { blendSnapshots, resolveTimeline, stateAt } from '../timeline';
import { validateProject } from '../validate';
import {
  DEMO_FRAME,
  SCHEMA_VERSION,
  type Camera,
  type Element,
  type ElementState,
  type FrameState,
  type Project,
  type TimingWindow,
  type TransitionEase,
  type TransitionPath,
} from '../types';

type Box = { x: number; y: number; width: number; height: number };

const WIDE: Camera = { x: 0, y: 0, width: 1920, height: 1080 };
/** Half as wide, moved: the second picture looks closer at the right half. */
const CLOSE: Camera = { x: 800, y: 300, width: 960, height: 540 };
const HOLD = 2;
const MOVE = 1;
/** Design pixels of the frame. */
const SCREEN = { width: DEMO_FRAME.designWidth, height: DEMO_FRAME.designHeight };

const box = (x: number, y: number, width: number, height: number, extra: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...extra });

/** A box as seen in a camera's window, in design pixels of the frame. */
const seen = (state: Box, camera: Camera): Box => {
  const share = toView({ ...state, opacity: 1 }, camera);
  return { x: share.x * SCREEN.width, y: share.y * SCREEN.height, width: share.width * SCREEN.width, height: share.height * SCREEN.height };
};
/** A box seen at `screen` (design pixels) in a camera's window, in world units. */
const placed = (screen: Box, camera: Camera, extra: Partial<ElementState> = {}): ElementState =>
  fromView({ x: screen.x / SCREEN.width, y: screen.y / SCREEN.height, width: screen.width / SCREEN.width, height: screen.height / SCREEN.height, opacity: 1, ...extra }, camera);

const HEADER_SCREEN: Box = { x: 80, y: 40, width: 900, height: 110 };

interface Picture {
  id: string;
  camera?: Camera;
  states: Record<string, ElementState>;
}

interface MoveOptions {
  ease?: TransitionEase;
  path?: TransitionPath;
  timing?: Record<string, TimingWindow>;
}

function project(elements: Element[], pictures: Picture[], move: MoveOptions = {}): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: pictures.map((picture) => ({ id: `s-${picture.id}`, text: `Picture ${picture.id}.`, durationSeconds: HOLD })) },
    story: {
      id: 'anchor',
      elements,
      snapshots: pictures.map((picture) => ({ id: picture.id, title: picture.id, states: picture.states, ...(picture.camera ? { camera: picture.camera } : {}) })),
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: pictures.map((picture) => ({ id: `b-${picture.id}`, snapshotId: picture.id, speechSegmentId: `s-${picture.id}` })) } },
      transitions: pictures.slice(1).map((picture, index) => ({
        id: `t${index + 1}`,
        fromSnapshotId: pictures[index]?.id ?? picture.id,
        toSnapshotId: picture.id,
        durationSeconds: MOVE,
        ease: move.ease ?? 'settle',
        path: move.path ?? 'straight',
        ...(move.timing ? { timing: move.timing } : {}),
      })),
    },
  };
}

const text = (id: string, extra: Partial<Element> = {}): Element => ({ id, content: { kind: 'text', text: 'Quarterly review' }, ...extra });
const anchored = (id: string): Element => text(id, { anchor: 'view' });

/** The header seen at one place in both pictures; a card that stays in the world. */
const twoPictures = (header: Element, move: MoveOptions = {}): Project =>
  project(
    [header, { id: 'card', content: { kind: 'text', text: 'Card' } }],
    [
      { id: 'p1', camera: WIDE, states: { [header.id]: placed(HEADER_SCREEN, WIDE), card: box(900, 400, 400, 300) } },
      { id: 'p2', camera: CLOSE, states: { [header.id]: placed(HEADER_SCREEN, CLOSE), card: box(900, 400, 400, 300) } },
    ],
    move,
  );

/** The time at `share` of the first move. */
function moveTime(value: Project, share: number, index = 0): number {
  const move = resolveTimeline(value).segments.filter((segment) => segment.kind === 'transition')[index];
  if (!move) throw new Error('no move');
  return move.startSeconds + move.durationSeconds * share;
}

const stateOf = (frame: FrameState, id: string): ElementState => {
  const state = frame.elements.find((element) => element.elementId === id);
  if (!state) throw new Error(`missing ${id}`);
  return state;
};

const seenAt = (value: Project, share: number, id: string): Box => {
  const frame = stateAt(value, moveTime(value, share));
  return seen(stateOf(frame, id), frame.camera);
};

const expectBox = (actual: Box, expected: Box, within: number) => {
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(actual[key] - expected[key])).toBeLessThanOrEqual(within);
};

describe('toView and fromView', () => {
  it('give the box back and keep the other fields', () => {
    const state = box(1000, 420, 300, 120, { opacity: 0.4, draw: 0.5 });
    const there = toView(state, CLOSE);
    expect(there.opacity).toBe(0.4);
    expect(there.draw).toBe(0.5);
    const back = fromView(there, CLOSE);
    expectBox(back, state, 1e-9);
    expect(back).toMatchObject({ opacity: 0.4, draw: 0.5 });
  });
});

describe('an element anchored to the view', () => {
  it.each([
    ['settle', 'straight'],
    ['arrive', 'straight'],
    ['glide', 'straight'],
    ['linear', 'straight'],
    ['settle', 'arc'],
  ] as const)('stands still on screen while the camera moves (%s, %s)', (ease, path) => {
    const value = twoPictures(anchored('header'), { ease, path });
    for (const share of [0.1, 0.5, 0.9]) expectBox(seenAt(value, share, 'header'), HEADER_SCREEN, 0.5);
  });

  it('is needed: the same element without the anchor moves on screen under settle', () => {
    const value = twoPictures(text('header'), { ease: 'settle' });
    const middle = seenAt(value, 0.5, 'header');
    const drift = Math.max(...(['x', 'y', 'width', 'height'] as const).map((key) => Math.abs(middle[key] - HEADER_SCREEN[key])));
    expect(drift).toBeGreaterThan(5);
  });

  it('stands still with a timing window of its own', () => {
    const value = twoPictures(anchored('header'), { ease: 'settle', timing: { header: { start: 0.3, end: 0.7 } } });
    for (const share of [0.1, 0.5, 0.9]) expectBox(seenAt(value, share, 'header'), HEADER_SCREEN, 0.5);
  });

  it('goes straight on screen when it moves there', () => {
    const target: Box = { x: 600, y: 700, width: 600, height: 150 };
    const value = project(
      [anchored('header')],
      [
        { id: 'p1', camera: WIDE, states: { header: placed(HEADER_SCREEN, WIDE) } },
        { id: 'p2', camera: CLOSE, states: { header: placed(target, CLOSE) } },
      ],
      { ease: 'linear' },
    );
    const middle = seenAt(value, 0.5, 'header');
    expect(middle.x + middle.width / 2).toBeCloseTo((HEADER_SCREEN.x + HEADER_SCREEN.width / 2 + target.x + target.width / 2) / 2, 3);
    expect(middle.y + middle.height / 2).toBeCloseTo((HEADER_SCREEN.y + HEADER_SCREEN.height / 2 + target.y + target.height / 2) / 2, 3);
  });

  it('carries its children: a child of an anchored panel stands still with it', () => {
    const panel: Element = { id: 'panel', content: { kind: 'plate' }, anchor: 'view' };
    const child: Element = { id: 'label', content: { kind: 'text', text: 'Goal' }, parentId: 'panel' };
    const inside = box(0.1, 0.2, 0.8, 0.5);
    const value = project(
      [panel, child],
      [
        { id: 'p1', camera: WIDE, states: { panel: placed(HEADER_SCREEN, WIDE), label: inside } },
        { id: 'p2', camera: CLOSE, states: { panel: placed(HEADER_SCREEN, CLOSE), label: inside } },
      ],
    );
    const label: Box = { x: HEADER_SCREEN.x + 0.1 * HEADER_SCREEN.width, y: HEADER_SCREEN.y + 0.2 * HEADER_SCREEN.height, width: 0.8 * HEADER_SCREEN.width, height: 0.5 * HEADER_SCREEN.height };
    for (const share of [0.1, 0.5, 0.9]) expectBox(seenAt(value, share, 'label'), label, 0.5);
  });

  it('fades in at its place as seen when it enters', () => {
    const value = project(
      [anchored('header'), text('card')],
      [
        { id: 'p1', camera: WIDE, states: { card: box(900, 400, 400, 300) } },
        { id: 'p2', camera: CLOSE, states: { header: placed(HEADER_SCREEN, CLOSE), card: box(900, 400, 400, 300) } },
      ],
    );
    const frame = stateAt(value, moveTime(value, 0.5));
    const header = stateOf(frame, 'header');
    expect(header.opacity).toBeGreaterThan(0);
    expect(header.opacity).toBeLessThan(1);
    expectBox(seen(header, frame.camera), HEADER_SCREEN, 0.5);
  });

  it('is blended by blendSnapshots as by stateAt, both ways', () => {
    const value = twoPictures(anchored('header'));
    const atMiddle = stateOf(stateAt(value, moveTime(value, 0.5)), 'header');
    const forward = blendSnapshots(value, 'p1', 'p2', 0.5);
    expectBox(stateOf(forward, 'header'), atMiddle, 1e-6);
    expectBox(seen(stateOf(forward, 'header'), forward.camera), HEADER_SCREEN, 0.5);
    const backward = blendSnapshots(value, 'p2', 'p1', 0.5);
    expectBox(stateOf(backward, 'header'), atMiddle, 1e-6);
    expectBox(seen(stateOf(backward, 'header'), backward.camera), HEADER_SCREEN, 0.5);
  });

  it('moves as an unanchored element when neither picture has a camera', () => {
    const pictures = (header: Element): Project =>
      project(
        [header],
        [
          { id: 'p1', states: { header: box(80, 40, 900, 110) } },
          { id: 'p2', states: { header: box(300, 600, 600, 80) } },
        ],
      );
    for (const share of [0.1, 0.5, 0.9]) {
      const withAnchor = pictures(anchored('header'));
      const without = pictures(text('header'));
      expectBox(stateOf(stateAt(withAnchor, moveTime(withAnchor, share)), 'header'), stateOf(stateAt(without, moveTime(without, share)), 'header'), 1e-9);
    }
  });
});

describe('the anchor field', () => {
  it('is kept by parseProject', () => {
    const value = parseProject(twoPictures(anchored('header')));
    expect(value.story.elements.find((element) => element.id === 'header')?.anchor).toBe('view');
  });

  it('is refused on a child', () => {
    const value = project(
      [
        { id: 'panel', content: { kind: 'plate' } },
        { id: 'label', content: { kind: 'text', text: 'Goal' }, parentId: 'panel', anchor: 'view' },
      ],
      [{ id: 'p1', states: { panel: box(0, 0, 400, 200), label: box(0.1, 0.1, 0.8, 0.8) } }],
    );
    const result = validateProject(value);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues).toContain('element "label": "anchor" is for top-level elements; a child follows its parent');
  });
});
