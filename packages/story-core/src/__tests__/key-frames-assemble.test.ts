import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { MAX_FAULTS } from '../free/faults';
import { assembleKeyFrames } from '../key-frames/assemble';
import { readKeyFramesAnswer } from '../key-frames/read';
import { validateProject } from '../validate';

type Json = Record<string, unknown>;

const { parcel, shops } = KEY_FRAMES_FIXTURES;
const snapshotsOf = (answer: Json): Json[] => answer.snapshots as Json[];
/** The answer with the snapshot `id` changed by `change`. */
const withSnapshot = (answer: Json, id: string, change: (snapshot: Json) => Json): Json => ({
  ...answer,
  snapshots: snapshotsOf(answer).map((snapshot) => (snapshot.id === id ? change(snapshot) : snapshot)),
});
/** The shops' first frame with the market shop on the old town shop. */
const crowded = (answer: Json): Json =>
  withSnapshot(answer, 'p1', (snapshot) => ({ ...snapshot, states: { ...(snapshot.states as Json), 'shop-market': { x: 260, y: 440, width: 200, height: 200, opacity: 1 } } }));

describe('assembleKeyFrames: the fixtures', () => {
  it.each(Object.entries(KEY_FRAMES_FIXTURES))('%s assembles without faults into a valid project', (name, fixture) => {
    const { project, sheet, faults } = assembleKeyFrames(fixture.answer, fixture.segments, name);
    expect(faults).toEqual([]);
    expect(project).not.toBeNull();
    expect(sheet).not.toBeNull();
    expect(validateProject(project).ok).toBe(true);
    const frameIds = readKeyFramesAnswer(fixture.answer).frameIds;
    const moves = project?.story.transitions.map(({ id, fromSnapshotId, toSnapshotId }) => [id, fromSnapshotId, toSnapshotId]);
    expect(moves).toEqual(frameIds.slice(1).map((id, index) => [`kf-${id}`, frameIds[index], id]));
  });

  it('draws the project in the font given', () => {
    expect(assembleKeyFrames(parcel.answer, parcel.segments, 'parcel', { font: 'lora' }).project?.theme?.font).toBe('lora');
  });

  it('gives the sheet of parcel: rows by scene, segments, hints, key visuals with their frames', () => {
    const { sheet } = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel');
    const hints = snapshotsOf(parcel.answer).map((snapshot) => snapshot.hint as Json | undefined);
    expect(sheet?.rows.map(({ snapshotId, sceneId, segmentIds }) => ({ snapshotId, sceneId, segmentIds }))).toEqual([
      { snapshotId: 'p1', sceneId: 'warehouse', segmentIds: ['s1'] },
      { snapshotId: 'p2', sceneId: 'warehouse', segmentIds: ['s2'] },
      { snapshotId: 'p3', sceneId: 'delivery', segmentIds: ['s3'] },
      { snapshotId: 'p4', sceneId: 'delivery', segmentIds: ['s4'] },
    ]);
    expect(sheet?.rows[0]?.hint).toBeNull();
    expect(sheet?.rows.slice(1).map((row) => row.hint)).toEqual(hints.slice(1));
    expect(sheet?.rows.map((row) => row.title)).toEqual(['The warehouse', 'A parcel leaves the shelf', 'To the door', 'The next day']);
    const parcelUse = sheet?.keyVisuals.find((visual) => visual.id === 'parcel');
    expect(parcelUse).toMatchObject({ elementId: 'parcel', name: 'The parcel', frames: ['p2', 'p3', 'p4'] });
  });

  it('gives the same result twice', () => {
    expect(assembleKeyFrames(shops.answer, shops.segments, 'shops')).toEqual(assembleKeyFrames(shops.answer, shops.segments, 'shops'));
  });
});

describe('assembleKeyFrames: faults', () => {
  it('stops at a fault of the shape with the reader faults only', () => {
    const answer = { ...parcel.answer, transitions: [{ id: 't1' }] };
    const result = assembleKeyFrames(answer, parcel.segments, 'parcel');
    expect(result).toEqual({ project: null, sheet: null, faults: readKeyFramesAnswer(answer).faults });
    expect(result.faults).toEqual(['Leave out "transitions": in a storyboard code makes the moves from the hints.']);
  });

  it('names a segment no beat speaks', () => {
    const segments = [...parcel.segments, { id: 's5', text: 'And then some.' }];
    const { project, faults } = assembleKeyFrames(parcel.answer, segments, 'parcel');
    expect(project).not.toBeNull();
    expect(faults).toContain('Segments no beat speaks: s5. Every segment must be spoken exactly once.');
  });

  it('names a scene without beats, and builds no project', () => {
    const answer = { ...parcel.answer, scenes: [...(parcel.answer.scenes as Json[]), { id: 'after', title: 'After', beats: [] }] };
    const { project, sheet, faults } = assembleKeyFrames(answer, parcel.segments, 'parcel');
    expect(project).toBeNull();
    expect(sheet).toBeNull();
    expect(faults).toEqual(['Scene "after" has no beats.']);
  });

  it('names two seen elements that overlap in a frame', () => {
    const { project, faults } = assembleKeyFrames(crowded(shops.answer), shops.segments, 'shops');
    expect(project).not.toBeNull();
    expect(faults.join('\n')).toMatch(/Picture "Three shops": "shop-old" and "shop-market" overlap by \d+%/);
  });

  it('reports a missing hint and a still fault together', () => {
    const answer = withSnapshot(crowded(shops.answer), 'p2', ({ hint: _hint, ...snapshot }) => snapshot);
    const { project, faults } = assembleKeyFrames(answer, shops.segments, 'shops');
    expect(project).not.toBeNull();
    expect(faults[0]).toBe('Key frame "p2" has no "hint": say how the story gets into it from "p1": { "moves", "text", "keeps" }.');
    expect(faults.some((fault) => fault.startsWith('Picture "Three shops"'))).toBe(true);
  });

  it('caps the faults at 30 lines, the last one counting the rest', () => {
    const count = 34;
    const ids = Array.from({ length: count }, (_value, index) => index + 1);
    const answer = {
      keyVisuals: [{ id: 'mark', name: 'Mark', role: 'The one thing.', elementId: 'mark' }],
      elements: [{ id: 'mark', content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } }],
      snapshots: ids.map((n) => ({ id: `p${n}`, title: `Frame ${n}`, states: { mark: { x: 860, y: 440, width: 200, height: 200, opacity: 1 } } })),
      scenes: [{ id: 'main', title: 'Main', beats: ids.map((n) => ({ id: `b${n}`, snapshotId: `p${n}`, speechSegmentId: `s${n}` })) }],
    };
    const segments = ids.map((n) => ({ id: `s${n}`, text: `Line ${n}.` }));
    const { faults } = assembleKeyFrames(answer, segments, 'many');
    expect(faults).toHaveLength(MAX_FAULTS);
    expect(faults[MAX_FAULTS - 1]).toMatch(/^\.\.\. and \d+ more faults\.$/);
  });
});
