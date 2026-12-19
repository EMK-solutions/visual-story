import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, fixedFrameFaults, frameDifferences, frameLabels, writtenAlike, type KeyFramesSide } from '../key-frames/compare';
import { withElementTones } from '../key-frames/tones';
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
      { kind: 'hint' },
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

describe('the model\'s own icons and its palette', () => {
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

  it('counts the default tones of a kind that names none, with the theme by model', () => {
    const asMap = (side: KeyFramesSide, tone?: string): KeyFramesSide => withElement(side, 'title', { content: { kind: 'map', map: 'world' }, ...(tone ? { tone } : {}) });
    const recoloured = (side: KeyFramesSide): KeyFramesSide => ({ ...side, project: { ...side.project, theme: { palette: { ...PALETTE, neutral: '#334155' } } } });
    const p1 = { frames: ['p1'], approved: ['p1'], keyVisuals: [] };
    expect(fixedFrameFaults(asMap(BASE), recoloured(asMap(BASE)), p1, { palette: true })).toEqual([looks('p1', '1.1', 'title')]);
    // A map's land is neutral whatever tone it names; a map without a scale uses no primary.
    expect(fixedFrameFaults(asMap(BASE, 'ink'), recoloured(asMap(BASE, 'ink')), p1, { palette: true })).toEqual([looks('p1', '1.1', 'title')]);
    const primaryOnly = (side: KeyFramesSide): KeyFramesSide => ({ ...side, project: { ...side.project, theme: { palette: { ...PALETTE, primary: '#1e40af' } } } });
    expect(fixedFrameFaults(asMap(BASE), primaryOnly(asMap(BASE)), p1, { palette: true }).join(' ')).not.toContain('"title" looks different');
    const scaled = (side: KeyFramesSide): KeyFramesSide => withElement(side, 'title', { tone: 'ink', content: { kind: 'map', map: 'world', scale: { min: 0, max: 10, breaks: [5] } } });
    const primary = (side: KeyFramesSide): KeyFramesSide => ({ ...side, project: { ...side.project, theme: { palette: { ...PALETTE, primary: '#1e40af' } } } });
    expect(fixedFrameFaults(scaled(BASE), primary(scaled(BASE)), { frames: ['p1'], approved: ['p1'], keyVisuals: [] }, { palette: true })[0]).toContain('"title" looks different');
  });

  it('counts the scale tone of a legend\'s map', () => {
    const withLegend = (side: KeyFramesSide): KeyFramesSide =>
      withElement(withElement(side, 'house', { tone: 'ink', content: { kind: 'map', map: 'world', scale: { min: 0, max: 10, breaks: [5], tone: 'positive' } } }), 'title', { content: { kind: 'legend', mapId: 'house' } });
    const positive = (side: KeyFramesSide): KeyFramesSide => ({ ...side, project: { ...side.project, theme: { palette: { ...PALETTE, positive: '#065f46' } } } });
    expect(fixedFrameFaults(withLegend(BASE), positive(withLegend(BASE)), { frames: ['p1'], approved: ['p1'], keyVisuals: [] }, { palette: true })).toEqual([looks('p1', '1.1', 'title')]);
  });
});

/** A side with one element's record changed in its project (not validated: the comparison reads records only). */
function withElement(side: KeyFramesSide, id: string, change: Json): KeyFramesSide {
  const elements = side.project.story.elements.map((element) => (element.id === id ? ({ ...element, ...change } as Element) : element));
  return { ...side, project: { ...side.project, story: { ...side.project.story, elements } } };
}

describe('what never faults a fixed frame', () => {
  const NOTHING_ELSE = { frames: ['p1', 'p2', 'p4'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] };
  const withP3 = (answer: Json, change: (snapshot: Json) => Json): Json => withSnapshot(answer, 'p3', change);

  it('a new element at the end of "elements", shown in a noted frame', () => {
    const elements = [...(parcel.answer.elements as Json[]), { id: 'truck', tone: 'primary', content: { kind: 'icon', icon: 'lucide:truck', shape: 'circle' } }];
    const after = sideOf(withP3({ ...parcel.answer, elements }, (snapshot) => ({ ...snapshot, contents: { main: { arrange: 'row', ids: ['parcel', 'house', 'truck'] } } })), parcel.segments);
    expect(fixedFrameFaults(PARCEL, after, NOTHING_ELSE)).toEqual([]);
  });

  it('an element removed from "elements" with the noted frame that showed it', () => {
    const elements = (parcel.answer.elements as Json[]).filter((element) => element.id !== 'house');
    const after = sideOf(withP3({ ...parcel.answer, elements }, (snapshot) => ({ ...snapshot, contents: { main: { arrange: 'row', ids: ['parcel'] } } })), parcel.segments);
    expect(fixedFrameFaults(PARCEL, after, NOTHING_ELSE)).toEqual([]);
  });

  it('engine-drawn elements put in another order by a change in a noted frame (dividers, backdrops)', () => {
    const SPLIT = { template: ['header header', 'left right'], divider: true };
    const p4 = (snapshot: Json): Json => ({ ...snapshot, areas: { ...SPLIT, show: { left: {} } }, contents: { left: { ids: ['parcel'] }, right: { ids: ['on-time'] } } });
    const base = withSnapshot(withP3(parcel.answer, (snapshot) => ({ ...snapshot, areas: SPLIT, contents: { left: { ids: ['parcel'] }, right: { ids: ['house'] } } })), 'p4', p4);
    const after = withSnapshot(withP3(parcel.answer, (snapshot) => ({ ...snapshot, contents: { main: { arrange: 'row', ids: ['parcel', 'house'] } } })), 'p4', p4);
    expect(fixedFrameFaults(sideOf(base, parcel.segments), sideOf(after, parcel.segments), { frames: ['p1', 'p2', 'p4'], approved: ['p4'], keyVisuals: ['warehouse'] })).toEqual([]);
  });

  it('a backdrop renumbered because a noted frame dropped an earlier look, while a new look of it still faults', () => {
    const show = (fill: string): Json => ({ template: 'header-main', show: { main: { fill } } });
    const answerWith = (p3Areas: Json, p4Fill = 'positive'): Json =>
      withSnapshot(withSnapshot(withP3(parcel.answer, (snapshot) => ({ ...snapshot, areas: p3Areas })), 'p2', (snapshot) => ({ ...snapshot, areas: show('primary') })), 'p4', (snapshot) => ({ ...snapshot, areas: show(p4Fill) }));
    const base = sideOf(answerWith(show('accent')), parcel.segments);
    const p4 = { frames: ['p4'], approved: ['p4'], keyVisuals: [] };
    expect(base.project.story.elements.map((element) => element.id)).toContain('main--area-3');
    expect(fixedFrameFaults(base, sideOf(answerWith({ template: 'header-main' }), parcel.segments), p4)).toEqual([]);
    const recoloured = fixedFrameFaults(base, sideOf(answerWith({ template: 'header-main' }, 'warning'), parcel.segments), p4);
    expect(recoloured).toHaveLength(1);
    expect(recoloured[0]).toContain('is no longer in it');
  });

  it('a text wording renumbered because a noted frame dropped an earlier one', () => {
    const titled = (texts?: Json) => (snapshot: Json): Json => ({ ...snapshot, contents: { header: { ids: ['title'] }, ...(snapshot.contents as Json) }, ...(texts ? { texts } : {}) });
    const answerWith = (p3Texts?: Json): Json =>
      withSnapshot(withSnapshot(withP3(parcel.answer, titled(p3Texts)), 'p2', titled()), 'p4', titled({ title: 'The next day' }));
    const base = sideOf(answerWith({ title: 'At the door' }), parcel.segments);
    expect(base.project.story.elements.map((element) => element.id)).toContain('title--text-3');
    expect(fixedFrameFaults(base, sideOf(answerWith(), parcel.segments), { frames: ['p4'], approved: ['p4'], keyVisuals: [] })).toEqual([]);
  });

  it('a view anchor the camera moves of other frames set', () => {
    const after = withElement(PARCEL, 'warehouse', { anchor: 'view' });
    expect(frameDifferences(PARCEL, after, 'p1')).toEqual([]);
  });
});

describe('the hint and the title of a frame', () => {
  const withHint = (hint: Json): Json => withSnapshot(parcel.answer, 'p3', (snapshot) => ({ ...snapshot, hint }));

  it('names a hint that changed and a title that changed, and the frame is changed', () => {
    const cut = sideOf(withHint({ moves: ['cut'], text: 'We cut straight to the door.', keeps: [] }), parcel.segments);
    expect(frameDifferences(PARCEL, cut, 'p3')).toEqual([{ kind: 'hint' }]);
    expect(changesOf(PARCEL, cut)).toEqual([
      ['p1', 'same'],
      ['p2', 'same'],
      ['p3', 'changed'],
      ['p4', 'same'],
    ]);
    const renamed = sideOf(withSnapshot(parcel.answer, 'p3', (snapshot) => ({ ...snapshot, title: 'At the door' })), parcel.segments);
    expect(frameDifferences(PARCEL, renamed, 'p3')).toEqual([{ kind: 'title' }]);
  });

  it('never faults a fixed frame for its hint or title', () => {
    const changed = sideOf(withSnapshot(withHint({ moves: ['cut'], text: 'We cut straight to the door.', keeps: [] }), 'p3', (snapshot) => ({ ...snapshot, title: 'At the door' })), parcel.segments);
    expect(fixedFrameFaults(PARCEL, changed, { frames: ['p3'], approved: ['p3'], keyVisuals: [] })).toEqual([]);
  });

});

describe('a tone for every coloured element (key-frames assembly)', () => {
  /** The parcel with the warehouse naming no tone, as a panel's icon often does. */
  const toneless = (answer: Json): Json => ({ ...answer, elements: (answer.elements as Json[]).map((element) => (element.id === 'warehouse' ? { id: element.id, content: element.content } : element)) });

  it('gives a toneless element primary, so a backdrop added first in a noted frame cannot recolour it in a fixed one', () => {
    const base = toneless(parcel.answer);
    const after = withSnapshot(base, 'p3', (snapshot) => ({ ...snapshot, areas: { template: 'header-main', show: { main: {} } } }));
    const before = sideOf(base, parcel.segments);
    const now = sideOf(after, parcel.segments);
    const indexOf = (side: KeyFramesSide): number => side.project.story.elements.findIndex((element) => element.id === 'warehouse');
    expect(indexOf(now)).not.toBe(indexOf(before));
    expect(before.project.story.elements[indexOf(before)]?.tone).toBe('primary');
    expect(now.project.story.elements[indexOf(now)]?.tone).toBe('primary');
    expect(frameDifferences(before, now, 'p1')).toEqual([]);
    expect(frameDifferences(before, now, 'p2')).toEqual([]);
  });

  it('gives a nested element its parent\'s tone, and leaves words and toned elements as they are', () => {
    const project: Project = {
      schemaVersion: SCHEMA_VERSION,
      frame: DEMO_FRAME,
      speech: { segments: [] },
      story: {
        id: 's',
        elements: [
          { id: 'card', tone: 'accent', content: { kind: 'card', variant: 'icon-left' } },
          { id: 'glyph', parentId: 'card', content: { kind: 'icon', icon: 'lucide:box' } },
          { id: 'words', content: { kind: 'text', text: 'Hello' } },
          { id: 'loose', content: { kind: 'shape', shape: 'circle' } },
        ] as Element[],
        snapshots: [],
        sceneIds: [],
        scenes: {},
        transitions: [],
      },
    } as unknown as Project;
    const toned = withElementTones(project).story.elements;
    expect(toned.map((element) => [element.id, element.tone])).toEqual([
      ['card', 'accent'],
      ['glyph', 'accent'],
      ['words', undefined],
      ['loose', 'primary'],
    ]);
    const allToned = withElementTones(project);
    expect(withElementTones(allToned)).toBe(allToned);
  });

  it('still assembles the fixtures without faults', () => {
    for (const fixture of [parcel, shops]) expect(assembleKeyFrames(fixture.answer, fixture.segments, 'tones').faults).toEqual([]);
  });
});

describe('a fixed frame the engine changed because of another frame', () => {
  const stat = (id: string, value: number): Json => ({ id, tone: 'primary', content: { kind: 'stat', value, label: id, sizedBy: 'box' } });
  const answerWith = (c: Json): Json => ({
    ...parcel.answer,
    elements: [...(parcel.answer.elements as Json[]), stat('a', 5), stat('b', 7), c],
    snapshots: (parcel.answer.snapshots as Json[]).map((snapshot) =>
      snapshot.id === 'p1'
        ? { ...snapshot, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['a', 'b'] } } }
        : snapshot.id === 'p3'
          ? { ...snapshot, contents: { main: { arrange: 'row', ids: ['b', 'c'] } } }
          : snapshot,
    ),
  });

  it('says that the engine changed a number the model wrote as before, and how to keep it', () => {
    const baseAnswer = answerWith(stat('c', 9));
    const afterAnswer = answerWith(stat('c', 123456));
    const faults = fixedFrameFaults(sideOf(baseAnswer, parcel.segments), sideOf(afterAnswer, parcel.segments), { frames: ['p1'], approved: ['p1'], keyVisuals: [] }, { isWrittenAlike: writtenAlike(baseAnswer, afterAnswer) });
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain(
      '"a" looks different though it is written as before: the engine changed it because of another key frame (numbers side by side share one width across the story, and a number keeps the decimals it has anywhere: set "width" or "decimals" on it to keep this frame)',
    );
  });

  it('tells elements written alike from elements written otherwise', () => {
    const isAlike = writtenAlike(answerWith(stat('c', 9)), answerWith(stat('c', 10)));
    expect(isAlike('a')).toBe(true);
    expect(isAlike('c')).toBe(false);
    expect(isAlike('nowhere')).toBe(false);
  });
});
