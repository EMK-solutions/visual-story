import { KEY_FRAMES_BLOCKS_FIXTURE, KEY_FRAMES_FIXTURES, KEY_FRAMES_VARIANTS_FIXTURE, assembleKeyFrames, speakerOf, viewportOf, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { KEY_VISUAL_MAX_ZOOM, KEY_VISUAL_PAD, keyVisualCamera, keyVisualProject } from '../key-visual-still';

const parcel = KEY_FRAMES_FIXTURES.parcel;
const project = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel').project as Project;

/** The parcel project with one element box set in snapshot p2. */
function withBox(box: { x: number; y: number; width: number; height: number }, over: { opacity?: number; parentId?: string } = {}): Project {
  const snapshots = project.story.snapshots.map((snapshot) =>
    snapshot.id === 'p2' ? { ...snapshot, states: { ...snapshot.states, parcel: { ...(snapshot.states.parcel as object), ...box, opacity: over.opacity ?? 1 } } } : snapshot,
  ) as Project['story']['snapshots'];
  const elements = project.story.elements.map((element) => (element.id === 'parcel' && over.parentId ? { ...element, parentId: over.parentId } : element));
  return { ...project, story: { ...project.story, snapshots, elements } };
}

const RATIO = 1920 / 1080;

describe('keyVisualCamera', () => {
  it('holds the grown box at the frame ratio, centred on the box', () => {
    const state = project.story.snapshots.find((one) => one.id === 'p2')?.states.parcel;
    const camera = keyVisualCamera(project, 'p2', 'parcel');
    if (!state || !camera) throw new Error('missing');
    expect(camera.width / camera.height).toBeCloseTo(RATIO, 9);
    expect(camera.x + camera.width / 2).toBeCloseTo(state.x + state.width / 2, 9);
    expect(camera.y + camera.height / 2).toBeCloseTo(state.y + state.height / 2, 9);
    const pad = KEY_VISUAL_PAD * Math.max(state.width, state.height);
    expect(camera.width).toBeGreaterThanOrEqual(state.width + 2 * pad - 1e-9);
    expect(camera.height).toBeGreaterThanOrEqual(state.height + 2 * pad - 1e-9);
  });

  it('heightens a tall box to 520 and widens it to the ratio', () => {
    const camera = keyVisualCamera(withBox({ x: 0, y: 0, width: 100, height: 400 }), 'p2', 'parcel');
    expect(camera?.height).toBeCloseTo(520, 9);
    expect(camera?.width).toBeCloseTo((520 * 16) / 9, 9);
    expect((camera?.x ?? 0) + (camera?.width ?? 0) / 2).toBeCloseTo(50, 9);
    expect((camera?.y ?? 0) + (camera?.height ?? 0) / 2).toBeCloseTo(200, 9);
  });

  it('widens a flat box to 520 and heightens it to the ratio', () => {
    const camera = keyVisualCamera(withBox({ x: 0, y: 0, width: 400, height: 100 }), 'p2', 'parcel');
    expect(camera?.width).toBeCloseTo(520, 9);
    expect(camera?.height).toBeCloseTo((520 * 9) / 16, 9);
  });

  it('gives none for an unseen element, a missing one, an unknown snapshot or a child', () => {
    expect(keyVisualCamera(withBox({ x: 0, y: 0, width: 100, height: 100 }, { opacity: 0 }), 'p2', 'parcel')).toBeNull();
    expect(keyVisualCamera(project, 'p2', 'nothing')).toBeNull();
    expect(keyVisualCamera(project, 'nope', 'parcel')).toBeNull();
    expect(keyVisualCamera(withBox({ x: 0, y: 0, width: 100, height: 100 }, { parentId: 'warehouse' }), 'p2', 'parcel')).toBeNull();
  });
});

describe('keyVisualProject', () => {
  it('changes only that snapshot camera and never the input', () => {
    const before = JSON.parse(JSON.stringify(project)) as Project;
    const made = keyVisualProject(project, 'p2', 'parcel');
    expect(project).toEqual(before);
    expect(made?.story.snapshots.find((one) => one.id === 'p2')?.camera).toEqual(keyVisualCamera(project, 'p2', 'parcel'));
    for (const snapshot of made?.story.snapshots ?? []) {
      if (snapshot.id !== 'p2') expect(snapshot).toEqual(project.story.snapshots.find((one) => one.id === snapshot.id));
    }
    expect(keyVisualProject(project, 'nope', 'parcel')).toBeNull();
  });
});

describe('keyVisualProject of a picture with a speaker', () => {
  it.each([{ kind: 'beside', side: 'left' }, { kind: 'speaker' }] as const)('shows the element on the whole output, without the speaker ($kind)', (staging) => {
    const staged: Project = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((one) => (one.id === 'p2' ? { ...one, staging } : one)) } };
    const made = keyVisualProject(staged, 'p2', 'parcel');
    const still = made?.story.snapshots.find((one) => one.id === 'p2');
    if (!made || !still) throw new Error('missing');
    expect(still.staging).toEqual({ kind: 'content' });
    expect((still.camera?.width ?? 0) / (still.camera?.height ?? 1)).toBeCloseTo(RATIO, 9);
    expect(viewportOf(made, still)).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(speakerOf(made, still)).toBeNull();
  });
});

describe('keyVisualProject alone camera', () => {
  it('puts the camera around a small element, never zooming in more than 4 times', () => {
    const small = withBox({ x: 900, y: 500, width: 20, height: 20 });
    const camera = keyVisualProject(small, 'p2', 'parcel', { alone: true })?.story.snapshots.find((one) => one.id === 'p2')?.camera;
    expect(camera?.width).toBeCloseTo(1920 / KEY_VISUAL_MAX_ZOOM, 9);
    expect((camera?.x ?? 0) + (camera?.width ?? 0) / 2).toBeCloseTo(910, 9);
    expect((camera?.y ?? 0) + (camera?.height ?? 0) / 2).toBeCloseTo(510, 9);
    expect((camera?.width ?? 0) / (camera?.height ?? 1)).toBeCloseTo(RATIO, 9);
  });
});

describe('keyVisualProject alone', () => {
  const statesOf = (made: Project | null, id: string) => made?.story.snapshots.find((one) => one.id === id)?.states ?? {};
  const steps = assembleKeyFrames(KEY_FRAMES_BLOCKS_FIXTURE.answer, KEY_FRAMES_BLOCKS_FIXTURE.segments, 'steps').project as Project;

  it('hides every other element in that snapshot and touches no other snapshot', () => {
    const made = keyVisualProject(project, 'p2', 'parcel', { alone: true });
    const was = project.story.snapshots.find((one) => one.id === 'p2');
    for (const [id, state] of Object.entries(statesOf(made, 'p2'))) {
      expect(state).toEqual(id === 'parcel' ? was?.states[id] : { ...was?.states[id], opacity: 0 });
    }
    expect(made?.story.snapshots.find((one) => one.id === 'p2')?.camera).toEqual(keyVisualCamera(project, 'p2', 'parcel'));
    for (const snapshot of made?.story.snapshots ?? []) {
      if (snapshot.id !== 'p2') expect(snapshot).toEqual(project.story.snapshots.find((one) => one.id === snapshot.id));
    }
  });

  it('keeps the parts of a copy and hides the other copies and the heading', () => {
    const states = statesOf(keyVisualProject(steps, 'k1', 'brief', { alone: true }), 'k1');
    for (const id of ['brief', 'brief--number', 'brief--label']) expect(states[id]?.opacity).toBeGreaterThan(0.01);
    for (const id of ['call', 'call--label', 'heading']) expect(states[id]?.opacity).toBe(0);
  });

  it('equals the plain close-up without the option or with alone false', () => {
    const plain = keyVisualProject(project, 'p2', 'parcel');
    expect(keyVisualProject(project, 'p2', 'parcel', {})).toEqual(plain);
    expect(keyVisualProject(project, 'p2', 'parcel', { alone: false })).toEqual(plain);
  });

  it('never changes the input', () => {
    const before = JSON.stringify(project);
    keyVisualProject(project, 'p2', 'parcel', { alone: true });
    expect(JSON.stringify(project)).toBe(before);
  });

  it('draws a block in its own look alone, and keeps the frame looks without alone (TT P5.3)', () => {
    const marked = assembleKeyFrames(KEY_FRAMES_VARIANTS_FIXTURE.answer, KEY_FRAMES_VARIANTS_FIXTURE.segments, 'variants').project as Project;
    const alone = statesOf(keyVisualProject(marked, 'k2', 'packed', { alone: true }), 'k2');
    for (const id of ['packed', 'packed--number', 'packed--label']) expect(alone[id]?.look).toBeUndefined();
    const framed = statesOf(keyVisualProject(marked, 'k2', 'packed'), 'k2');
    expect(framed.packed?.look?.variant).toBe('active');
    expect(framed['packed--number']?.look?.variant).toBe('active');
  });

  it('gives none where the plain close-up gives none', () => {
    expect(keyVisualProject(project, 'nope', 'parcel', { alone: true })).toBeNull();
    expect(keyVisualProject(steps, 'k1', 'brief--label', { alone: true })).toBeNull();
    expect(keyVisualProject(steps, 'k1', 'pen', { alone: true })).toBeNull();
  });
});
