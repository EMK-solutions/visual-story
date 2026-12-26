import { describe, expect, it } from 'vitest';
import * as storyCore from '../index';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { assembleFreeStory } from '../free/story';
import { stagingOf, type Staging } from '../staging/types';
import { withStagings, withoutStagings, type StagedRange } from '../staging/write';
import { DEMO_FRAME, VERTICAL_FRAME, type Frame, type Project } from '../types';

type Json = Record<string, unknown>;

const LEFT: Staging = { kind: 'beside', side: 'left' };
const CORNER: Staging = { kind: 'over', corner: 'bottom-right' };
const SPEAKER: Staging = { kind: 'speaker' };
const CONTENT: Staging = { kind: 'content' };
const at = (first: number, last: number, staging: Staging): StagedRange => ({ first, last, staging });

const beat = (snapshotId: string, segment: number, more: number[] = []): Json => ({
  id: `b-${snapshotId}-${segment}`,
  snapshotId,
  speechSegmentId: `s${segment}`,
  ...(more.length > 0 ? { moreSegmentIds: more.map((number) => `s${number}`) } : {}),
});
const answerOf = (snapshots: unknown[], beats: unknown[], transitions?: unknown): Json => ({ snapshots, scenes: [{ id: 'one', beats }], ...(transitions === undefined ? {} : { transitions }) });
const written = (answer: unknown, ranges: readonly StagedRange[]): unknown[] => {
  const result = withStagings(answer, ranges);
  expect(result.faults).toEqual([]);
  return (result.answer as { snapshots: Array<{ staging?: unknown }> }).snapshots.map(({ staging }) => staging);
};

describe('withStagings', () => {
  it('is exported from the package index', () => {
    expect(storyCore.withStagings).toBe(withStagings);
    expect(storyCore.withoutStagings).toBe(withoutStagings);
  });

  it('gives a snapshot the layout of the scene that shows it, by any of its segments', () => {
    const answer = answerOf([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [beat('a', 1), beat('b', 2, [3, 4]), beat('c', 5)]);
    expect(written(answer, [at(1, 1, LEFT), at(2, 4, CORNER), at(5, 5, SPEAKER)])).toEqual([LEFT, CORNER, SPEAKER]);
  });

  it('writes no "content", and none outside every scene', () => {
    const { answer } = withStagings(answerOf([{ id: 'a' }, { id: 'b' }], [beat('a', 1), beat('b', 2)]), [at(1, 1, CONTENT)]);
    expect((answer as { snapshots: Json[] }).snapshots.some((snapshot) => 'staging' in snapshot)).toBe(false);
  });

  it('drops what the model wrote, with and without layouts', () => {
    const answer = answerOf([{ id: 'a', staging: CORNER }, { id: 'b', staging: 'nonsense' }], [beat('a', 1), beat('b', 2)]);
    expect(written(answer, [at(1, 2, LEFT)])).toEqual([LEFT, LEFT]);
    expect(written(answer, [])).toEqual([undefined, undefined]);
  });

  it('gives a picture that nothing shows none', () => {
    expect(written(answerOf([{ id: 'a' }, { id: 'spare', staging: LEFT }], [beat('a', 1)]), [at(1, 1, LEFT)])).toEqual([LEFT, undefined]);
  });

  describe('a picture that only a move passes', () => {
    const stories = (from: Staging, to: Staging, via: unknown): unknown[] =>
      written(answerOf([{ id: 'a' }, { id: 'v' }, { id: 'w' }, { id: 'b' }], [beat('a', 1), beat('b', 2)], [{ id: 't', fromSnapshotId: 'a', toSnapshotId: 'b', via }]), [at(1, 1, from), at(2, 2, to)]);
    const both = [{ snapshotId: 'v' }, { snapshotId: 'w' }];

    it('has the layout the move arrives at, one or two of them', () => {
      expect(stories(CONTENT, LEFT, [{ snapshotId: 'v' }])).toEqual([undefined, LEFT, undefined, LEFT]);
      expect(stories(CORNER, LEFT, both)).toEqual([CORNER, LEFT, LEFT, LEFT]);
    });

    it('is never covered while something else can be seen', () => {
      expect(stories(LEFT, SPEAKER, both)).toEqual([LEFT, LEFT, LEFT, SPEAKER]);
      expect(stories(SPEAKER, LEFT, both)).toEqual([SPEAKER, LEFT, LEFT, LEFT]);
      expect(stories(SPEAKER, SPEAKER, both)).toEqual([SPEAKER, SPEAKER, SPEAKER, SPEAKER]);
    });

    it('is a fault when two moves ask for two layouts', () => {
      const moves = [
        { id: 't1', fromSnapshotId: 'a', toSnapshotId: 'b', via: [{ snapshotId: 'x' }] },
        { id: 't2', fromSnapshotId: 'b', toSnapshotId: 'c', via: [{ snapshotId: 'x' }] },
      ];
      const answer = answerOf([{ id: 'a' }, { id: 'x' }, { id: 'b' }, { id: 'c' }], [beat('a', 1), beat('b', 2), beat('c', 3)], moves);
      expect(withStagings(answer, [at(1, 2, LEFT), at(3, 3, CORNER)])).toEqual({
        answer,
        faults: ['Snapshot "x" is passed in moves to pictures with different layouts. Give each move a snapshot of its own.'],
      });
      expect(withStagings(answer, [at(1, 3, LEFT)]).faults).toEqual([]);
    });
  });

  describe('a snapshot shown twice', () => {
    const answer = answerOf([{ id: 'k2' }], [beat('k2', 1), beat('k2', 2)]);

    it('is fine in scenes of one layout, a default share written out or not', () => {
      expect(written(answer, [at(1, 1, LEFT), at(2, 2, { ...LEFT, share: 60 })])).toEqual([LEFT]);
    });

    it('is a fault in scenes of two', () => {
      const result = withStagings(answer, [at(1, 1, LEFT)]);
      expect(result.faults).toEqual(['Snapshot "k2" is shown in scenes with different layouts, so it cannot fit both. Give each scene a snapshot of its own.']);
      expect(result.answer).toBe(answer);
    });
  });

  it('keeps of a picture that the speaker fills only what is not covered', () => {
    const kept = { id: 'a', title: 'Hello', kind: 'key', parentSnapshotId: 'z', hint: { moves: ['fade'], text: 'T', keeps: [] } };
    const { answer } = withStagings(answerOf([{ ...kept, areas: { template: 'main' }, contents: {}, states: {}, camera: {}, reveal: [], texts: {} }], [beat('a', 1)]), [at(1, 1, SPEAKER)]);
    expect((answer as { snapshots: unknown[] }).snapshots).toEqual([{ ...kept, staging: SPEAKER }]);
  });

  it.each<[string, unknown]>([
    ['no object', 'text'],
    ['no snapshots', { scenes: [] }],
    ['snapshots that are no list', { snapshots: {}, scenes: 3 }],
  ])('passes %s through', (_name, answer) => {
    expect(withStagings(answer, [at(1, 1, LEFT)])).toEqual({ answer, faults: [] });
    expect(withoutStagings(answer)).toBe(answer);
  });

  it('passes malformed snapshots, beats, scenes and moves through', () => {
    const snapshots = [null, 'x', { title: 'no id' }, { id: 7 }, { id: 'a' }];
    const answer = { snapshots, scenes: [null, { beats: 'x' }, { beats: [null, { snapshotId: 4 }, { snapshotId: 'a' }, beat('a', 1), { ...beat('a', 1), speechSegmentId: 'x1', moreSegmentIds: 'y' }] }], transitions: [null, { via: 3 }, { via: [null] }] };
    const result = withStagings(answer, [at(1, 1, LEFT)]);
    expect(result).toEqual({ answer: { ...answer, snapshots: [...snapshots.slice(0, 4), { id: 'a', staging: LEFT }] }, faults: [] });
  });

  it('never changes its input, and gives it back when nothing differs', () => {
    const answer = answerOf([{ id: 'a', areas: {}, staging: CORNER }, { id: 'b' }], [beat('a', 1), beat('b', 2)]);
    const before = JSON.parse(JSON.stringify(answer)) as Json;
    const ranges = [at(1, 1, SPEAKER), at(2, 2, LEFT)];
    const { answer: staged } = withStagings(answer, ranges);
    expect(answer).toEqual(before);
    expect(withStagings(staged, ranges).answer).toBe(staged);
    const plain = withoutStagings(answer);
    expect(plain).toEqual({ ...before, snapshots: [{ id: 'a', areas: {} }, { id: 'b' }] });
    expect(withoutStagings(plain)).toBe(plain);
    expect(withStagings(plain, []).answer).toBe(plain);
  });
});

describe('an answer with layouts, assembled', () => {
  const { parcel } = KEY_FRAMES_FIXTURES;
  const segments = parcel.segments;

  function assembled(answer: unknown, ranges: readonly StagedRange[], frame: Frame): Project {
    const staged = withStagings(answer, ranges);
    const { project, faults } = assembleKeyFrames(staged.answer, segments, 'staged', { frame });
    expect([...staged.faults, ...faults]).toEqual([]);
    if (project === null) throw new Error('no project');
    return project;
  }
  const layouts = ({ story }: Project): string[] => story.snapshots.map((snapshot) => stagingOf(snapshot).kind);

  /** The parcel story whose last frame is the speaker: the figure is on it alone, so nothing shows it. */
  const withSpeakerAtTheEnd = (): Json => {
    const snapshots = (parcel.answer.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p4' ? { ...snapshot, hint: { moves: ['fade'], text: 'The speaker takes over.', keeps: [] } } : snapshot));
    return { ...parcel.answer, snapshots };
  };

  it('is a storyboard with the speaker beside it, without one, and with him alone', () => {
    const project = assembled(withSpeakerAtTheEnd(), [at(1, 2, LEFT), at(3, 3, CONTENT), at(4, 4, SPEAKER)], DEMO_FRAME);
    expect(layouts(project)).toEqual(['beside', 'beside', 'content', 'speaker']);
  });

  it('is a vertical storyboard with the speaker below, then in a corner', () => {
    const clearOfSpeaker = { template: ['header', 'main', '.'], rows: ['auto', '1fr', '38%'] };
    const column = (snapshot: Json): Json => (snapshot.id === 'p3' || snapshot.id === 'p4' ? { ...snapshot, areas: clearOfSpeaker, contents: { main: { ...(snapshot.contents as { main: Json }).main, arrange: 'column' } } } : snapshot);
    const answer = { ...parcel.answer, snapshots: (parcel.answer.snapshots as Json[]).map(column) };
    const project = assembled(answer, [at(1, 2, { kind: 'stacked', speaker: 'bottom' }), at(3, 4, CORNER)], VERTICAL_FRAME);
    expect(project.frame).toEqual(VERTICAL_FRAME);
    expect(layouts(project)).toEqual(['stacked', 'stacked', 'over', 'over']);
  });

  it('has the layout on every step of a reveal', () => {
    const note = (id: string): Json => ({ id, content: { kind: 'text', text: id, style: 'title', align: 'center' } });
    const answer = {
      elements: [note('first'), note('second')],
      snapshots: [{ id: 'p1', title: 'P1', areas: { template: 'main' }, contents: { main: { arrange: 'row', ids: ['first', 'second'] } }, reveal: { steps: [['first'], ['second']] } }],
      transitions: [],
      scenes: [{ id: 'main', title: 'Main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }] }],
    };
    const { project, faults } = assembleFreeStory(withStagings(answer, [at(1, 2, LEFT)]).answer, segments.slice(0, 2), 'reveal');
    if (project === null) throw new Error(faults.join('\n'));
    expect(project.story.snapshots.length).toBeGreaterThan(1);
    expect(new Set(layouts(project))).toEqual(new Set(['beside']));
  });
});
