import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import type { FreeSegment } from '../free/faults';
import { assembleKeyFrames } from '../key-frames/assemble';
import { compareKeyFrames, fixedFrameFaults, type FrameDifference, type KeyFramesSide } from '../key-frames/compare';
import { keptSceneFits, newAnswerSceneId, sceneRunDrift, sceneRunOf, type RunScene, type SceneRun } from '../key-frames/scene-run';

type Json = Record<string, unknown>;

const { parcel, shops } = KEY_FRAMES_FIXTURES;
const segmentsTo = (count: number): FreeSegment[] => Array.from({ length: count }, (_, index) => ({ id: `s${index + 1}`, text: `Words of segment ${index + 1}.` }));

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

function sideOf(answer: unknown, count = 20): KeyFramesSide {
  const { project, sheet, faults } = assembleKeyFrames(answer, segmentsTo(count), 'run');
  if (project === null || sheet === null) throw new Error(`The answer did not assemble: ${faults.join(' ')}`);
  return { project, sheet };
}

const keep = (sceneId: string, first: number): RunScene => ({ kind: 'keep', sceneId, first });
const make = (sceneId: string, first: number, last: number): RunScene => ({ kind: 'make', sceneId, title: 'New', first, last });
/** The run on a frozen base: a change of an input would throw. */
const runOf = (answer: Json, scenes: RunScene[], approved: string[] = []): SceneRun => sceneRunOf(deepFreeze({ side: sideOf(answer), answer }), deepFreeze(scenes), approved);

const listIn = (answer: Json, field: string): Json[] => (answer[field] ?? []) as Json[];
const idsIn = (answer: Json, field: string): unknown[] => listIn(answer, field).map((entry) => entry.id);
const frameIn = (answer: Json, id: string): Json => listIn(answer, 'snapshots').find((one) => one.id === id) ?? {};
const segmentsIn = (answer: Json): unknown[] => listIn(answer, 'scenes').flatMap((scene) => listIn(scene, 'beats').flatMap((beat) => [beat.speechSegmentId, ...((beat.moreSegmentIds as string[] | undefined) ?? [])]));
const without = (value: Json, field: string): Json => Object.fromEntries(Object.entries(value).filter(([key]) => key !== field));
const withFrame = (answer: Json, id: string, change: (frame: Json) => Json): Json => ({ ...answer, snapshots: listIn(answer, 'snapshots').map((frame) => (frame.id === id ? change(frame) : frame)) });
const addElements = (answer: Json, elements: Json[]): Json => ({ ...answer, elements: [...listIn(answer, 'elements'), ...elements] });
const icon = (id: string): Json => ({ id, tone: 'primary', content: { kind: 'icon', icon: 'lucide:truck', shape: 'circle' } });
const beat = (id: string, snapshotId: string, speechSegmentId: string, moreSegmentIds?: string[]): Json => ({ id, snapshotId, speechSegmentId, ...(moreSegmentIds ? { moreSegmentIds } : {}) });

/** Every difference of the kept frames between the base and the reduced storyboard, but the hints. */
const changesOf = (run: SceneRun, answer: Json = run.answer): FrameDifference[] =>
  compareKeyFrames(run.held, sideOf(answer), { palette: true }).frames.flatMap((frame) => frame.differences.filter((difference) => difference.kind !== 'hint'));

/** Shops cut in two scenes of two key frames. */
const SHOPS_IN_TWO: Json = {
  ...shops.answer,
  scenes: [
    { id: 'old', title: 'The old town', beats: [beat('b1', 'p1', 's1'), beat('b2', 'p2', 's2')] },
    { id: 'new', title: 'The station', beats: [beat('b3', 'p3', 's3'), beat('b4', 'p4', 's4')] },
  ],
};

describe('sceneRunOf: scenes, segments and joints', () => {
  it('is exported from the package index', () => {
    expect(storyCore.sceneRunOf).toBe(sceneRunOf);
    expect(storyCore.sceneRunDrift).toBe(sceneRunDrift);
  });

  it('adds a scene first', () => {
    const run = runOf(parcel.answer, [make('scene-1', 1, 2), keep('warehouse', 3), keep('delivery', 5)]);
    expect(segmentsIn(run.answer)).toEqual(['s3', 's4', 's5', 's6']);
    expect(run.joints).toEqual([{ frameId: 'p1', before: null, oldHint: null }]);
    expect(run.held.sheet.rows.map((row) => row.segmentIds)).toEqual([['s3'], ['s4'], ['s5'], ['s6']]);
    expect([...run.labels]).toEqual([['p1', '2.1'], ['p2', '2.2'], ['p3', '3.1'], ['p4', '3.2']]);
    expect(changesOf(run)).toEqual([]);
  });

  it('adds a scene in the middle: the frame after it is a joint without its hint', () => {
    const run = runOf(parcel.answer, [keep('warehouse', 1), make('scene-1', 3, 4), keep('delivery', 5)], ['p4', 'p1', 'gone']);
    expect(segmentsIn(run.answer)).toEqual(['s1', 's2', 's5', 's6']);
    expect(run.joints).toEqual([{ frameId: 'p3', before: null, oldHint: frameIn(parcel.answer, 'p3').hint }]);
    expect(frameIn(run.answer, 'p3')).not.toHaveProperty('hint');
    expect(frameIn(run.answer, 'p4')).toEqual(frameIn(parcel.answer, 'p4'));
    expect(run.fixed).toEqual({ frames: ['p1', 'p2', 'p3', 'p4'], approved: ['p1', 'p4'], keyVisuals: ['warehouse', 'parcel'] });
    expect(changesOf(run)).toEqual([]);
  });

  it('adds a scene last: nothing kept is touched', () => {
    const run = runOf(parcel.answer, [keep('warehouse', 1), keep('delivery', 3), make('scene-1', 5, 5)]);
    expect(run.answer).toEqual(parcel.answer);
    expect(run.joints).toEqual([]);
  });

  it('makes a scene again with more and with fewer segments', () => {
    for (const last of [5, 1]) {
      const run = runOf(parcel.answer, [make('warehouse', 1, last), keep('delivery', last + 1)]);
      expect(segmentsIn(run.answer)).toEqual([`s${last + 1}`, `s${last + 2}`]);
      expect(run.joints.map((joint) => joint.frameId)).toEqual(['p3']);
      expect(changesOf(run)).toEqual([]);
    }
  });

  it('gives the same answer when every scene stays in its place', () => {
    const answer = addElements(parcel.answer, [icon('dead')]);
    const run = runOf(answer, [keep('warehouse', 1), keep('delivery', 3)]);
    expect(run.answer).toEqual(answer);
    expect(run.joints).toEqual([]);
    expect(run.reuse).toEqual([]);
  });

  it('puts two scenes in another order', () => {
    const run = runOf(parcel.answer, [keep('delivery', 1), keep('warehouse', 3)]);
    expect(idsIn(run.answer, 'scenes')).toEqual(['delivery', 'warehouse']);
    expect(idsIn(run.answer, 'snapshots')).toEqual(['p3', 'p4', 'p1', 'p2']);
    expect(segmentsIn(run.answer)).toEqual(['s1', 's2', 's3', 's4']);
    // p3 is the first frame now: it needs no hint, so it is no joint, but its old hint is gone.
    expect(run.joints).toEqual([{ frameId: 'p1', before: 'p4', oldHint: null }]);
    expect(frameIn(run.answer, 'p3')).not.toHaveProperty('hint');
    expect(changesOf(run)).toEqual([]);
  });

  it('removes and reorders at once', () => {
    const answer: Json = {
      ...parcel.answer,
      scenes: [
        { id: 'one', title: 'One', beats: [beat('b1', 'p1', 's1')] },
        { id: 'two', title: 'Two', beats: [beat('b2', 'p2', 's2')] },
        { id: 'three', title: 'Three', beats: [beat('b3', 'p3', 's3'), beat('b4', 'p4', 's4')] },
      ],
    };
    const run = runOf(answer, [keep('three', 1), keep('two', 3)]);
    expect(idsIn(run.answer, 'snapshots')).toEqual(['p3', 'p4', 'p2']);
    expect(run.joints.map(({ frameId, before }) => [frameId, before])).toEqual([['p2', 'p4']]);
    expect(changesOf(run)).toEqual([]);
  });

  it('shifts moreSegmentIds with the scene', () => {
    const answer: Json = {
      ...parcel.answer,
      scenes: [
        { id: 'warehouse', title: 'In the warehouse', beats: [beat('b1', 'p1', 's1', ['s2']), beat('b2', 'p2', 's3')] },
        { id: 'delivery', title: 'On the road', beats: [beat('b3', 'p3', 's4', ['s5', 's6']), beat('b4', 'p4', 's7')] },
      ],
    };
    const run = runOf(answer, [make('scene-1', 1, 1), keep('delivery', 2)]);
    expect(segmentsIn(run.answer)).toEqual(['s2', 's3', 's4', 's5']);
    expect(run.held.sheet.rows.map((row) => row.segmentIds)).toEqual([['s2', 's3', 's4'], ['s5']]);
    expect(changesOf(run)).toEqual([]);
  });
});

describe('sceneRunOf: what a joint took over is written in', () => {
  const ONLY_DELIVERY = [keep('delivery', 1)];

  it('the header of the first scene', () => {
    const run = runOf(parcel.answer, ONLY_DELIVERY);
    expect(frameIn(run.answer, 'p3').contents).toEqual({ main: { arrange: 'row', ids: ['parcel', 'house'] }, header: { ids: ['title'] } });
    expect(changesOf(run)).toEqual([]);
    // The control: without the header written in, both frames lose it.
    const bare = withFrame(run.answer, 'p3', () => without(frameIn(parcel.answer, 'p3'), 'hint'));
    expect(changesOf(run, bare)).toContainEqual({ kind: 'hidden', elementId: 'title' });
  });

  it('the backdrop of the header', () => {
    const areas = { template: 'header-main', show: { header: { fill: 'accent', strength: 0.3 } } };
    const run = runOf(withFrame(parcel.answer, 'p1', (frame) => ({ ...frame, areas })), ONLY_DELIVERY);
    expect(frameIn(run.answer, 'p3').areas).toEqual(areas);
    expect(changesOf(run)).toEqual([]);
  });

  it('no backdrop that a frame between dropped', () => {
    const shown = withFrame(parcel.answer, 'p1', (frame) => ({ ...frame, areas: { template: 'header-main', show: { header: {} } } }));
    const run = runOf(withFrame(shown, 'p2', (frame) => ({ ...frame, areas: { template: 'header-main', show: { header: false } } })), ONLY_DELIVERY);
    expect(frameIn(run.answer, 'p3').areas).toEqual({ template: 'header-main' });
    expect(changesOf(run)).toEqual([]);
  });

  it('the words of a header that changed', () => {
    const run = runOf(withFrame(parcel.answer, 'p2', (frame) => ({ ...frame, texts: { title: 'Off the shelf' } })), ONLY_DELIVERY);
    expect(frameIn(run.answer, 'p3')).toMatchObject({ contents: { header: { ids: ['title'] } }, texts: { title: 'Off the shelf' } });
    expect(changesOf(run)).toEqual([]);
  });

  it('nothing into free pictures; a pan that no longer holds is only a hint', () => {
    const run = runOf(SHOPS_IN_TWO, [keep('new', 1), keep('old', 3)]);
    expect(frameIn(run.answer, 'p3')).toEqual(without(frameIn(shops.answer, 'p3'), 'hint'));
    expect(frameIn(run.answer, 'p1')).toEqual(frameIn(shops.answer, 'p1'));
    expect(changesOf(run)).toEqual([]);
  });
});

const panel = (id: string): Json => ({
  id,
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width: 300,
    height: 300,
    children: [
      { id: `${id}-icon`, box: { x: 100, y: 40, width: 100, height: 100 }, content: { kind: 'icon', icon: 'lucide:truck', shape: 'plain' } },
      { id: `${id}-name`, box: { x: 20, y: 180, width: 260, height: 60 }, content: { kind: 'text', text: 'Panel', style: 'title', align: 'center' } },
    ],
  },
});
/** The parcel's elements and panels `a`, `b`, `c`, with one scene of one key frame per entry. */
function storyOf(frames: Json[]): Json {
  const snapshots = frames.map((frame, index) => ({ title: `Frame ${index + 1}`, ...(index > 0 ? { hint: { moves: ['move'], text: 'It goes on.', keeps: [] } } : {}), ...frame, id: `f${index + 1}` }));
  const scenes = snapshots.map(({ id }, index) => ({ id: `c${index + 1}`, title: `C${index + 1}`, beats: [beat(`b${index + 1}`, id, `s${index + 1}`)] }));
  return { title: 'Panels', keyVisuals: parcel.answer.keyVisuals, elements: [...listIn(parcel.answer, 'elements'), panel('a'), panel('b'), panel('c')], snapshots, scenes };
}
const keepAll = (...ids: string[]): RunScene[] => ids.map((id, index) => keep(id, index + 1));
const inRow = (ids: string[]): Json => ({ arrange: 'row', ids });

describe('sceneRunOf: the types of panels are written in', () => {
  const ALL = { main: inRow(['a', 'b', 'c']) };
  const BARS = { a: 'bar', b: 'bar', c: 'bar' };
  const areas = { template: 'header-main' };

  it('from a scene that goes', () => {
    const run = runOf(storyOf([{ areas, contents: ALL, types: BARS }, { areas, contents: ALL }]), keepAll('c2'));
    expect(frameIn(run.answer, 'f2').types).toEqual(BARS);
    expect(changesOf(run)).toEqual([]);
    expect(changesOf(run, withFrame(run.answer, 'f2', (frame) => without(frame, 'types')))).not.toEqual([]);
  });

  it("the panel's own type into a frame that came before them and now comes after", () => {
    const run = runOf(storyOf([{ areas, contents: ALL }, { areas, contents: ALL, types: { a: 'bar' } }]), keepAll('c2', 'c1'));
    expect(frameIn(run.answer, 'f1').types).toEqual({ a: 'card' });
    expect(changesOf(run)).toEqual([]);
  });

  it('across free pictures and into them, and only for panels the kept frames show', () => {
    const free = { arrange: { area: { x: 100, y: 200, width: 1700, height: 600 }, layout: 'row', ids: ['a', 'b'] } };
    const run = runOf(storyOf([{ areas, contents: ALL, types: BARS }, free, { areas, contents: { main: inRow(['a', 'b']) } }]), keepAll('c2', 'c3'));
    expect(frameIn(run.answer, 'f2').types).toEqual({ a: 'bar', b: 'bar' });
    expect(changesOf(run)).toEqual([]);
  });
});

describe('sceneRunOf: pins and the compact look are written in', () => {
  const main = { areas: { template: 'header-main' }, contents: { main: inRow(['a', 'b']) } };
  const ASIDE = { template: ['header header', 'aside main'] };
  const beside = { contents: { main: { ids: ['parcel'] }, aside: { arrange: 'column', ids: ['a', 'b'] } } };

  it('an agenda that moved from main into an aside', () => {
    const run = runOf(storyOf([main, { areas: ASIDE, ...beside }]), keepAll('c2'));
    expect(frameIn(run.answer, 'f2').pin).toEqual({ ids: ['a', 'b'], to: 'aside' });
    expect(changesOf(run)).toEqual([]);
    expect(changesOf(run, withFrame(run.answer, 'f2', (frame) => without(frame, 'pin')))).not.toEqual([]);
  });

  it('a walkthrough into an aside that is taken over', () => {
    const run = runOf(storyOf([main, { areas: ASIDE, walkthrough: { ids: ['a', 'b'] }, contents: { main: { ids: ['parcel'] } } }, { areas: ASIDE, contents: { main: { ids: ['house'] } } }]), keepAll('c3'));
    expect(frameIn(run.answer, 'f3')).toMatchObject({ contents: { aside: { arrange: 'column', ids: ['a', 'b'] } }, pin: { ids: ['a', 'b'], to: 'aside' } });
    expect(changesOf(run)).toEqual([]);
  });

  it('into a later frame, when only that one shows a panel from before', () => {
    const run = runOf(storyOf([main, { areas: main.areas, contents: { main: { ids: ['parcel'] } } }, { areas: ASIDE, ...beside }]), keepAll('c2', 'c3'));
    expect(frameIn(run.answer, 'f2')).not.toHaveProperty('pin');
    expect(frameIn(run.answer, 'f3').pin).toEqual({ ids: ['a', 'b'], to: 'aside' });
    expect(changesOf(run)).toEqual([]);
  });

  it('a panel pinned to a footer, and one pinned to a corner', () => {
    const FOOTER = { template: ['main', 'footer'] };
    const footer = runOf(storyOf([{ areas: FOOTER, contents: { main: { ids: ['parcel'] } }, pin: { ids: ['a'], to: 'footer' } }, { areas: FOOTER, contents: { main: { ids: ['house'] } } }]), keepAll('c2'));
    expect(frameIn(footer.answer, 'f2')).toMatchObject({ contents: { footer: { ids: ['a'] } }, pin: { ids: ['a'], to: 'footer' } });
    expect(changesOf(footer)).toEqual([]);
    const small = { areas: { template: ['main'], margin: 200 }, contents: { main: { ids: ['parcel'] } } };
    const corner = runOf(storyOf([{ ...small, pin: { ids: ['a'], to: 'top-left' } }, { ...small, contents: { main: { ids: ['house'] } } }]), keepAll('c2'));
    expect(frameIn(corner.answer, 'f2').pin).toEqual({ ids: ['a'], to: 'top-left' });
    expect(changesOf(corner)).toEqual([]);
  });

  it('not into a nav: the scene cannot stay exactly', () => {
    const NAV = { template: ['nav main'] };
    const run = runOf(storyOf([main, { areas: NAV, contents: { main: { ids: ['parcel'] }, nav: { arrange: 'column', ids: ['a', 'b'] } } }, { areas: main.areas, contents: { main: { ids: ['house'] } } }]), keepAll('c2', 'c3'));
    expect(frameIn(run.answer, 'f2')).not.toHaveProperty('pin');
    const reduced = sideOf(run.answer);
    expect(keptSceneFits(run, reduced)).toEqual([{ sceneId: 'c2', drifting: ['f2'] }, { sceneId: 'c3', drifting: [] }]);
    expect(sceneRunDrift(run, reduced)).toHaveLength(1);
  });
});

describe('sceneRunOf: frames that go are named nowhere', () => {
  it('drops the parent frame and the focus frame of what stays, and keeps those that stay', () => {
    const focused = (id: string, frame: string): Json => ({ ...(listIn(parcel.answer, 'elements').find((one) => one.id === id) ?? {}), focusSnapshotId: frame });
    const elements = listIn(parcel.answer, 'elements').map((one) => (one.id === 'house' ? focused('house', 'p1') : one.id === 'parcel' ? focused('parcel', 'p4') : one));
    const answer = withFrame(withFrame({ ...parcel.answer, elements }, 'p3', (frame) => ({ ...frame, parentSnapshotId: 'p1' })), 'p4', (frame) => ({ ...frame, parentSnapshotId: 'p3' }));
    const run = runOf(answer, [keep('delivery', 1)]);
    expect(frameIn(run.answer, 'p3')).not.toHaveProperty('parentSnapshotId');
    expect(frameIn(run.answer, 'p4').parentSnapshotId).toBe('p3');
    const left = listIn(run.answer, 'elements');
    expect(left.find(({ id }) => id === 'house')).not.toHaveProperty('focusSnapshotId');
    expect(left.find(({ id }) => id === 'parcel')?.focusSnapshotId).toBe('p4');
    expect(changesOf(run)).toEqual([]);
  });
});

describe('sceneRunOf: elements and key visuals', () => {
  it('drops an element only a removed frame shows, and keeps a former key visual for reuse', () => {
    const run = runOf(parcel.answer, [keep('delivery', 1)]);
    expect(idsIn(run.answer, 'elements')).toEqual(['title', 'warehouse', 'parcel', 'house', 'on-time']);
    expect(idsIn(run.answer, 'keyVisuals')).toEqual(['parcel']);
    expect(run.reuse).toEqual([listIn(parcel.answer, 'keyVisuals')[0]]);
    expect(run.fixed.keyVisuals).toEqual(['parcel']);
    expect(idsIn(runOf(parcel.answer, [keep('warehouse', 1)]).answer, 'elements')).toEqual(['title', 'warehouse', 'parcel']);
  });

  it('counts the frames of a key visual: twice stays, once and never go to reuse', () => {
    const visuals = [...listIn(parcel.answer, 'keyVisuals'), { id: 'title', name: 'The title', role: 'Names the story.', elementId: 'title' }];
    const run = runOf({ ...parcel.answer, keyVisuals: visuals }, [keep('warehouse', 1)]);
    expect(idsIn(run.answer, 'keyVisuals')).toEqual(['warehouse', 'title']);
    expect(run.reuse.map(({ id }) => id)).toEqual(['parcel']);
    expect(runOf(parcel.answer, [keep('delivery', 1)]).reuse.map(({ id }) => id)).toEqual(['warehouse']);
  });

  it('keeps an element that a state, a pin or another element names', () => {
    const named = addElements(shops.answer, [icon('unseen'), icon('dead')]);
    const hidden = withFrame({ ...named, scenes: SHOPS_IN_TWO.scenes }, 'p3', (frame) => ({ ...frame, states: { ...(frame.states as Json), unseen: { x: 0, y: 0, width: 10, height: 10, opacity: 0 } } }));
    const run = runOf(hidden, [keep('new', 1)]);
    expect(idsIn(run.answer, 'elements')).toContain('unseen');
    expect(idsIn(run.answer, 'elements')).not.toContain('dead');
    expect(changesOf(run)).toEqual([]);

    const pinned = withFrame(addElements(parcel.answer, [icon('logo')]), 'p4', (frame) => ({ ...frame, pin: { ids: ['logo'], to: 'bottom-right' } }));
    expect(idsIn(runOf(pinned, [keep('delivery', 1)]).answer, 'elements')).toContain('logo');
  });

  it('keeps the element whose part or copy a kept frame names, and the ends of a line that stays', () => {
    const line: Json = { id: 'line', content: { kind: 'connector', fromId: 'shop-old', toId: 'far--dot' } };
    const answer = addElements({ ...shops.answer, scenes: SHOPS_IN_TWO.scenes }, [icon('far'), line, icon('dead')]);
    const side = sideOf(shops.answer);
    const frames = withFrame(answer, 'p3', (frame) => ({ ...frame, states: { ...(frame.states as Json), line: { x: 0, y: 0, width: 0, height: 0, opacity: 0 } } }));
    const rows = side.sheet.rows.map((row, index) => ({ ...row, sceneId: index < 2 ? 'old' : 'new' }));
    const run = sceneRunOf({ side: { ...side, sheet: { ...side.sheet, rows } }, answer: frames }, [keep('new', 1)], []);
    expect(idsIn(run.answer, 'elements')).toEqual(expect.arrayContaining(['line', 'far']));
    expect(idsIn(run.answer, 'elements')).not.toContain('dead');
  });
});

describe('sceneRunDrift', () => {
  const stat = (id: string, value: number): Json => ({ id, tone: 'primary', content: { kind: 'stat', value, label: 'Orders', sizedBy: 'box' } });
  /** `few` stands beside the widest number in the first scene, and beside a short one in the second. */
  const NUMBERS: Json = (() => {
    const base = addElements(parcel.answer, [stat('few', 7), stat('wide', 123456789), stat('short', 12)]);
    const first = withFrame(base, 'p2', (frame) => ({ ...frame, contents: { main: { arrange: 'row', ids: ['warehouse', 'parcel', 'few', 'wide'] } } }));
    return withFrame(first, 'p4', (frame) => ({ ...without(frame, 'states'), contents: { main: { arrange: 'row', ids: ['parcel', 'few', 'short'] } } }));
  })();

  it('finds nothing in the parcel', () => {
    const run = runOf(parcel.answer, [keep('delivery', 1)]);
    expect(sceneRunDrift(run, sideOf(run.answer))).toEqual([]);
  });

  it('names a frame whose numbers lost the widest one, with its label in the new story', () => {
    const run = runOf(NUMBERS, [make('scene-1', 1, 1), keep('delivery', 2)]);
    const drift = sceneRunDrift(run, sideOf(run.answer));
    expect(drift).toHaveLength(1);
    expect(drift[0]).toMatch(/^Key frame "p4" \(2\.2\) is fixed \(its scene is kept\) but changed: .*"few" looks different though it is written as before.*set "width": /);
    expect(drift[0]).not.toContain('notApplied');
    expect(keptSceneFits(run, sideOf(run.answer))).toEqual([{ sceneId: 'delivery', drifting: ['p4'] }]);
  });
});

describe('fixedFrameFaults: the words of a run of scenes', () => {
  const before = sideOf(parcel.answer);
  const after = sideOf(withFrame(parcel.answer, 'p3', (frame) => ({ ...frame, contents: { main: { ids: ['parcel'] } } })));
  const fixed = { frames: ['p3'], approved: [], keyVisuals: [] };

  it('takes the labels and why it is fixed from the options, and today\'s words without them', () => {
    expect(fixedFrameFaults(before, after, fixed)[0]).toMatch(/^Key frame "p3" \(2\.1\) is fixed \(no note is about it\)/);
    expect(fixedFrameFaults(before, after, fixed, { labels: new Map([['p3', '3.1']]), fixedBy: 'scenes' })[0]).toMatch(/^Key frame "p3" \(3\.1\) is fixed \(its scene is kept\)/);
    expect(fixedFrameFaults(before, after, { ...fixed, approved: ['p3'] }, { fixedBy: 'scenes' })[0]).toContain('is fixed (approved)');
  });

  it('says why a key visual is fixed', () => {
    const gone = sideOf({ ...parcel.answer, keyVisuals: listIn(parcel.answer, 'keyVisuals').slice(1) });
    const visual = { frames: [], approved: [], keyVisuals: ['warehouse'] };
    expect(fixedFrameFaults(before, gone, visual)[0]).toContain('is fixed (no note names it)');
    expect(fixedFrameFaults(before, gone, visual, { fixedBy: 'scenes' })[0]).toContain('is fixed (kept key frames show it)');
  });
});

describe('newAnswerSceneId', () => {
  it('gives the first number free', () => {
    expect(newAnswerSceneId(new Set())).toBe('scene-1');
    expect(newAnswerSceneId(new Set(['scene-1', 'scene-2', 'scene-4']))).toBe('scene-3');
  });
});
