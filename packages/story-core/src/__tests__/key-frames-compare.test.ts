import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, fixedFrameFaults, frameDifferences, frameLabels, type KeyFramesSide } from '../key-frames/compare';
import { splitUpdateAnswer } from '../key-frames/update';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project } from '../types';
import type { FreeSegment } from '../free/faults';

type Json = Record<string, unknown>;

const { parcel, shops } = KEY_FRAMES_FIXTURES;

/** An assembled side of a comparison; fails the test when the answer does not assemble. */
function sideOf(answer: unknown, segments: readonly FreeSegment[]): KeyFramesSide {
  const { project, sheet } = assembleKeyFrames(answer, segments, 'compare');
  if (project === null || sheet === null) throw new Error('The answer did not assemble.');
  return { project, sheet };
}

const snapshotsOf = (answer: Json): Json[] => answer.snapshots as Json[];
const withSnapshot = (answer: Json, id: string, change: (snapshot: Json) => Json): Json => ({
  ...answer,
  snapshots: snapshotsOf(answer).map((snapshot) => (snapshot.id === id ? change(snapshot) : snapshot)),
});
/** Shops with one state of p2 changed. */
const withP2State = (elementId: string, change: (state: Json) => Json): Json =>
  withSnapshot(shops.answer, 'p2', (snapshot) => {
    const states = snapshot.states as Record<string, Json>;
    return { ...snapshot, states: { ...states, [elementId]: change(states[elementId] ?? {}) } };
  });
const changesOf = (before: KeyFramesSide, after: KeyFramesSide): Array<[string, string]> =>
  compareKeyFrames(before, after).frames.map((frame) => [frame.frameId, frame.change]);

const PARCEL = sideOf(parcel.answer, parcel.segments);
const SHOPS = sideOf(shops.answer, shops.segments);
const ALL_PARCEL = { frames: ['p1', 'p2', 'p3', 'p4'], approved: [], keyVisuals: ['warehouse', 'parcel'] };

describe('compareKeyFrames: a storyboard against itself', () => {
  it('finds every frame and key visual the same, and no fixed-input fault', () => {
    const comparison = compareKeyFrames(PARCEL, sideOf(parcel.answer, parcel.segments));
    expect(comparison.frames.map((frame) => frame.change)).toEqual(['same', 'same', 'same', 'same']);
    expect(comparison.keyVisuals).toEqual([
      { id: 'warehouse', change: 'same' },
      { id: 'parcel', change: 'same' },
    ]);
    expect(fixedFrameFaults(PARCEL, sideOf(parcel.answer, parcel.segments), ALL_PARCEL)).toEqual([]);
  });

  it('labels the frames by scene and frame number', () => {
    expect([...frameLabels(PARCEL.sheet)]).toEqual([
      ['p1', '1.1'],
      ['p2', '1.2'],
      ['p3', '2.1'],
      ['p4', '2.2'],
    ]);
  });
});

describe('frameDifferences: free pictures', () => {
  it('keeps a box moved by less than half a pixel the same, and names one moved by 2', () => {
    const near = sideOf(withP2State('old-label', (state) => ({ ...state, x: (state.x as number) + 0.3 })), shops.segments);
    expect(frameDifferences(SHOPS, near, 'p2')).toEqual([]);
    const far = sideOf(withP2State('old-label', (state) => ({ ...state, x: (state.x as number) + 2 })), shops.segments);
    expect(frameDifferences(SHOPS, far, 'p2')).toEqual([{ kind: 'state', elementId: 'old-label' }]);
  });

  it('names an element no longer seen and one newly seen', () => {
    const hidden = sideOf(withP2State('old-label', (state) => ({ ...state, opacity: 0 })), shops.segments);
    expect(frameDifferences(SHOPS, hidden, 'p2')).toEqual([{ kind: 'hidden', elementId: 'old-label' }]);
    const shown = sideOf(withP2State('station-label', (state) => ({ ...state, opacity: 1 })), shops.segments);
    expect(frameDifferences(SHOPS, shown, 'p2')).toEqual([{ kind: 'shown', elementId: 'station-label' }]);
  });

  it('names a camera that moved by 1', () => {
    const moved = sideOf(withSnapshot(shops.answer, 'p2', (snapshot) => ({ ...snapshot, camera: { ...(snapshot.camera as Json), x: ((snapshot.camera as Json).x as number) + 1 } })), shops.segments);
    expect(frameDifferences(SHOPS, moved, 'p2')).toEqual([{ kind: 'camera' }]);
  });

  it('names an element whose tone changed in every frame it is seen in', () => {
    const elements = (shops.answer.elements as Json[]).map((element) => (element.id === 'shop-old' ? { ...element, tone: 'warning' } : element));
    const toned = sideOf({ ...shops.answer, elements }, shops.segments);
    for (const id of ['p1', 'p2', 'p3', 'p4']) expect(frameDifferences(SHOPS, toned, id)).toEqual([{ kind: 'element', elementId: 'shop-old' }]);
    expect(compareKeyFrames(SHOPS, toned).keyVisuals).toEqual([
      { id: 'old-town-shop', change: 'changed' },
      { id: 'station-shop', change: 'same' },
    ]);
  });

  it('ignores focusSnapshotId set on an element only after', () => {
    const project = { ...SHOPS.project, story: { ...SHOPS.project.story, elements: SHOPS.project.story.elements.map((element) => (element.id === 'shop-old' ? { ...element, focusSnapshotId: 'p2' } : element)) } };
    expect(compareKeyFrames(SHOPS, { ...SHOPS, project }).frames.every((frame) => frame.change === 'same')).toBe(true);
  });
});

describe('frameDifferences: a child in a group', () => {
  const group: Element = { id: 'group', content: { kind: 'group' } };
  const child: Element = { id: 'child', parentId: 'group', content: { kind: 'icon', icon: 'lucide:star' } };
  const childAt = (x: number): ElementState => ({ x, y: 0.1, width: 0.5, height: 0.5, opacity: 1 });
  const sideWith = (childState: ElementState): KeyFramesSide => {
    const project: Project = {
      schemaVersion: SCHEMA_VERSION,
      frame: DEMO_FRAME,
      speech: { segments: [{ id: 's1', text: 'One.' }] },
      story: {
        id: 'nested',
        elements: [group, child],
        snapshots: [{ id: 'p1', title: 'Group', states: { group: { x: 100, y: 100, width: 800, height: 600, opacity: 1 }, child: childState } }],
        sceneIds: ['main'],
        scenes: { main: { id: 'main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
        transitions: [],
      },
    } as Project;
    return { project, sheet: { rows: [{ snapshotId: 'p1', sceneId: 'main', title: 'Group', segmentIds: ['s1'], hint: null }], keyVisuals: [] } };
  };

  it('judges a child by fractions of its parent', () => {
    const before = sideWith(childAt(0.25));
    expect(frameDifferences(before, sideWith(childAt(0.2503)), 'p1')).toEqual([]);
    expect(frameDifferences(before, sideWith(childAt(0.252)), 'p1')).toEqual([{ kind: 'state', elementId: 'child' }]);
  });
});

describe('compareKeyFrames: segments, gone and new frames', () => {
  it('names a row that covers other segments', () => {
    const rows = PARCEL.sheet.rows.map((row) => (row.snapshotId === 'p2' ? { ...row, segmentIds: ['s2', 's3'] } : row));
    expect(frameDifferences(PARCEL, { ...PARCEL, sheet: { ...PARCEL.sheet, rows } }, 'p2')).toEqual([{ kind: 'segments', before: ['s2'], after: ['s2', 's3'] }]);
  });

  it('lists a frame left out as gone, after the others, and the frame that took its words as changed', () => {
    const answer = parcel.answer;
    const scenes = (answer.scenes as Json[]).map((scene) =>
      scene.id === 'delivery' ? { ...scene, beats: [{ id: 'b3', snapshotId: 'p3', speechSegmentId: 's3', moreSegmentIds: ['s4'] }] } : scene,
    );
    const shorter = {
      ...answer,
      elements: (answer.elements as Json[]).filter((element) => element.id !== 'on-time'),
      snapshots: snapshotsOf(answer).filter((snapshot) => snapshot.id !== 'p4'),
      scenes,
    };
    const comparison = compareKeyFrames(PARCEL, sideOf(shorter, parcel.segments));
    expect(comparison.frames.map((frame) => [frame.frameId, frame.change])).toEqual([
      ['p1', 'same'],
      ['p2', 'same'],
      ['p3', 'changed'],
      ['p4', 'gone'],
    ]);
    expect(comparison.frames[2]?.differences).toEqual([{ kind: 'segments', before: ['s3'], after: ['s3', 's4'] }]);
  });

  it('lists a row only after has as new', () => {
    const rows = [...PARCEL.sheet.rows, { snapshotId: 'p5', sceneId: 'delivery', title: 'Later', segmentIds: [], hint: null }];
    expect(changesOf(PARCEL, { ...PARCEL, sheet: { ...PARCEL.sheet, rows } }).at(-1)).toEqual(['p5', 'new']);
  });

  it('finds the update fixture changed in p3 only: a truck in place of the house', () => {
    const { answer } = splitUpdateAnswer(KEY_FRAMES_UPDATE_FIXTURE.answer, KEY_FRAMES_UPDATE_FIXTURE.request);
    const comparison = compareKeyFrames(PARCEL, sideOf(answer, parcel.segments));
    expect(comparison.frames.map((frame) => [frame.frameId, frame.change])).toEqual([
      ['p1', 'same'],
      ['p2', 'same'],
      ['p3', 'changed'],
      ['p4', 'same'],
    ]);
    expect(comparison.frames[2]?.differences).toEqual([
      { kind: 'hidden', elementId: 'house' },
      { kind: 'shown', elementId: 'truck' },
    ]);
    expect(comparison.keyVisuals.map((visual) => visual.change)).toEqual(['same', 'same']);
  });
});

describe('fixedFrameFaults', () => {
  const fixed = (frames: string[], approved: string[] = [], keyVisuals: string[] = []): { frames: string[]; approved: string[]; keyVisuals: string[] } => ({ frames, approved, keyVisuals });

  it('names a fixed frame that is missing', () => {
    const rows = PARCEL.sheet.rows.filter((row) => row.snapshotId !== 'p4');
    expect(fixedFrameFaults(PARCEL, { ...PARCEL, sheet: { ...PARCEL.sheet, rows } }, fixed(['p4']))).toEqual([
      'Key frame "p4" (2.2) is fixed (no note is about it) but is missing. Return it exactly as it was.',
    ]);
  });

  it('names the changes of a fixed frame joined by "; ", approved or not', () => {
    const elements = (parcel.answer.elements as Json[]).map((element) => (element.id === 'parcel' ? { ...element, tone: 'positive' } : element));
    const after = sideOf({ ...parcel.answer, elements }, parcel.segments);
    const rows = after.sheet.rows.map((row) => (row.snapshotId === 'p2' ? { ...row, segmentIds: ['s2', 's3'] } : row));
    const changed = { ...after, sheet: { ...after.sheet, rows } };
    const looks = '"parcel" looks different (an element, its own icon and the colours of its tones look the same in every key frame: change them only when the element is in no fixed key frame)';
    expect(fixedFrameFaults(PARCEL, changed, fixed(['p2'], ['p2']))).toEqual([
      `Key frame "p2" (1.2) is fixed (approved) but changed: it covers s2, s3 instead of s2; ${looks}. Return it exactly as it was.`,
    ]);
    expect(fixedFrameFaults(PARCEL, after, fixed(['p3']))).toEqual([`Key frame "p3" (2.1) is fixed (no note is about it) but changed: ${looks}. Return it exactly as it was.`]);
  });

  it('names the other parts: camera, new, gone, place or size', () => {
    const moved = sideOf(
      withSnapshot(withP2State('old-label', (state) => ({ ...state, opacity: 0 })), 'p2', (snapshot) => ({
        ...snapshot,
        camera: { ...(snapshot.camera as Json), y: ((snapshot.camera as Json).y as number) + 5 },
        states: { ...(snapshot.states as Json), 'station-label': { ...((snapshot.states as Record<string, Json>)['station-label'] ?? {}), opacity: 1 }, 'shop-old': { x: 210, y: 440, width: 200, height: 200, opacity: 1 } },
      })),
      shops.segments,
    );
    expect(fixedFrameFaults(SHOPS, moved, fixed(['p2']))).toEqual([
      'Key frame "p2" (1.2) is fixed (no note is about it) but changed: its camera moved; "old-label" is no longer in it; "shop-old" has another place or size; "station-label" is new in it. Return it exactly as it was.',
    ]);
  });

  it('names a fixed key visual that is missing or changed', () => {
    const without = { ...PARCEL, sheet: { ...PARCEL.sheet, keyVisuals: PARCEL.sheet.keyVisuals.filter((visual) => visual.id !== 'warehouse') } };
    expect(fixedFrameFaults(PARCEL, without, fixed([], [], ['warehouse']))).toEqual(['Key visual "warehouse" is fixed (no note names it) but is missing. Keep it in "keyVisuals" with the same element.']);
    const renamed = { ...PARCEL, sheet: { ...PARCEL.sheet, keyVisuals: PARCEL.sheet.keyVisuals.map((visual) => (visual.id === 'warehouse' ? { ...visual, name: 'The depot' } : visual)) } };
    expect(fixedFrameFaults(PARCEL, renamed, fixed([], [], ['warehouse']))).toEqual(['Key visual "warehouse" is fixed (no note names it) but changed: its name, role or element changed. Return it as it was.']);
    const elements = (parcel.answer.elements as Json[]).map((element) => (element.id === 'warehouse' ? { ...element, tone: 'accent' } : element));
    expect(fixedFrameFaults(PARCEL, sideOf({ ...parcel.answer, elements }, parcel.segments), fixed([], [], ['warehouse']))).toEqual([
      'Key visual "warehouse" is fixed (no note names it) but changed: its element "warehouse" looks different. Return it as it was.',
    ]);
  });
});

describe('the model\'s own icons, its palette and the order of elements', () => {
  const BOX = { viewBox: '0 0 24 24', paths: ['M3 7 L12 3 L21 7 L12 11 Z'] };
  const HOME = { viewBox: '0 0 24 24', paths: ['M3 11 L12 3 L21 11 V21 H3 Z'] };
  const PALETTE = { primary: '#2563eb', accent: '#f59e0b', positive: '#16a34a' };
  /** The parcel drawn with the model's own icons (the parcel `custom:box`, the house `custom:home`, seen in p3 only) and palette. */
  const drawn = (icons: Json = { box: BOX, home: HOME }, palette: Json = PALETTE): Json => ({
    ...parcel.answer,
    icons,
    palette,
    elements: (parcel.answer.elements as Json[]).map((element) => {
      if (element.id === 'parcel') return { ...element, content: { kind: 'icon', icon: 'custom:box', shape: 'circle' } };
      if (element.id === 'house') return { ...element, content: { kind: 'icon', icon: 'custom:home', shape: 'circle' } };
      return element;
    }),
  });
  const BASE = sideOf(drawn(), parcel.segments);
  const APPROVED = { frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] };
  const looks = (id: string, label: string, element: string): string =>
    `Key frame "${id}" (${label}) is fixed (approved) but changed: "${element}" looks different (an element, its own icon and the colours of its tones look the same in every key frame: change them only when the element is in no fixed key frame). Return it exactly as it was.`;

  it('faults a redrawn icon of an element seen in an approved frame', () => {
    const after = sideOf(drawn({ box: { ...BOX, paths: ['M2 2 H22 V22 H2 Z'] }, home: HOME }), parcel.segments);
    expect(fixedFrameFaults(BASE, after, APPROVED)).toEqual([looks('p2', '1.2', 'parcel')]);
    expect(frameDifferences(BASE, after, 'p3')).toEqual([{ kind: 'element', elementId: 'parcel' }]);
  });

  it('lets an icon change that only a noted frame shows', () => {
    const after = sideOf(drawn({ box: BOX, home: { ...HOME, strokeWidth: 3 } }), parcel.segments);
    expect(fixedFrameFaults(BASE, after, APPROVED)).toEqual([]);
    expect(frameDifferences(BASE, after, 'p3')).toEqual([{ kind: 'element', elementId: 'house' }]);
  });

  it('faults a new colour of a tone seen in a fixed frame when the theme is the model\'s, and not with a preset', () => {
    const after = sideOf(drawn({ box: BOX, home: HOME }, { ...PALETTE, accent: '#22c55e' }), parcel.segments);
    expect(fixedFrameFaults(BASE, after, APPROVED, { palette: true })).toEqual([looks('p2', '1.2', 'parcel')]);
    expect(fixedFrameFaults(BASE, after, APPROVED)).toEqual([]);
  });

  it('lets a tone change that no fixed frame shows', () => {
    const after = sideOf(drawn({ box: BOX, home: HOME }, { ...PALETTE, positive: '#0d9488' }), parcel.segments);
    expect(fixedFrameFaults(BASE, after, APPROVED, { palette: true })).toEqual([]);
    expect(compareKeyFrames(BASE, after, { palette: true }).frames.map((frame) => frame.change)).toEqual(['same', 'same', 'same', 'changed']);
  });

  it('names elements of a frame that lie on one another in another order', () => {
    const elements = parcel.answer.elements as Json[];
    const swapped = [elements[0], elements[2], elements[1], ...elements.slice(3)];
    const after = sideOf({ ...parcel.answer, elements: swapped }, parcel.segments);
    expect(frameDifferences(PARCEL, after, 'p2')).toEqual([{ kind: 'order' }]);
    expect(frameDifferences(PARCEL, after, 'p1')).toEqual([]);
    expect(fixedFrameFaults(PARCEL, after, { frames: ['p2'], approved: [], keyVisuals: [] })).toEqual([
      'Key frame "p2" (1.2) is fixed (no note is about it) but changed: its elements lie on one another in another order (keep their order in "elements"). Return it exactly as it was.',
    ]);
  });
});
