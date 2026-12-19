import { KEY_FRAMES_FIXTURES, assembleKeyFrames, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { KEY_VISUAL_PAD, keyVisualCamera, keyVisualProject } from '../key-visual-still';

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
