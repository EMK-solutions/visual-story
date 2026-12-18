import { describe, expect, it } from 'vitest';
import { markKey, type FrameMark, type FrameSource } from '@/lib/key-frame-types';
import { facetCounts, filterFrames, groupFrames, markStateOf, stepSelection, valuesOf } from '../key-frames-view';
import { frame, mark } from './fixtures';

const sources = new Map<string, FrameSource>([
  ['demo:a', { key: 'demo:a', kind: 'demo', label: 'A', group: 'Counting', origin: 'demo', best: true }],
  ['v2:b', { key: 'v2:b', kind: 'v2', label: 'B', group: 'Maps', origin: 'by-hand', best: true }],
]);
const marksOf = (...items: FrameMark[]) => new Map(items.map((item) => [markKey(item.sourceKey, item.snapshotId), item]));
const none = marksOf();

describe('markStateOf', () => {
  it('is unmarked without a mark', () => expect(markStateOf(frame('s1'), none)).toBe('unmarked'));
  it('is the verdict when the hash matches', () => expect(markStateOf(frame('s1'), marksOf(mark('s1', 'fix')))).toBe('fix'));
  it('is changed when the hash differs', () => expect(markStateOf(frame('s1'), marksOf(mark('s1', 'fix', 'old')))).toBe('changed'));
  it('keys by source and snapshot', () => expect(markStateOf(frame('s1'), marksOf(mark('s1', 'fix', 'h-s1', 'v2:b')))).toBe('unmarked'));
});

describe('valuesOf', () => {
  const f = frame('s1', { types: ['text', 'icon'] as never, countBucket: '7+' });
  it('gives several types', () => expect(valuesOf(f, 'types', sources, none)).toEqual(['text', 'icon']));
  it('takes group and origin from the source', () => {
    expect(valuesOf(f, 'group', sources, none)).toEqual(['Counting']);
    expect(valuesOf(f, 'origin', sources, none)).toEqual(['demo']);
  });
  it('falls back for an unknown source', () => expect(valuesOf(frame('s', { sourceKey: 'x' }), 'group', sources, none)).toEqual(['unknown']));
  it('gives the mark state', () => expect(valuesOf(f, 'mark', sources, marksOf(mark('s1', 'best')))).toEqual(['best']));
  it('gives plain fields as strings', () => {
    expect(valuesOf(f, 'countBucket', sources, none)).toEqual(['7+']);
    expect(valuesOf(f, 'arrangement', sources, none)).toEqual(['row']);
  });
});

describe('filterFrames', () => {
  const frames = [frame('s1', { arrangement: 'row' }), frame('s2', { arrangement: 'grid', types: ['icon', 'text'] as never }), frame('s3', { sourceKey: 'v2:b', arrangement: 'grid' })];
  it('passes everything without filters or with empty lists', () => {
    expect(filterFrames(frames, {}, sources, none)).toHaveLength(3);
    expect(filterFrames(frames, { arrangement: [] }, sources, none)).toHaveLength(3);
  });
  it('matches any value of a family', () => expect(filterFrames(frames, { arrangement: ['row', 'grid'] }, sources, none)).toHaveLength(3));
  it('needs every family to match', () => expect(filterFrames(frames, { arrangement: ['grid'], group: ['Maps'] }, sources, none).map((f) => f.snapshotId)).toEqual(['s3']));
  it('matches one of several types', () => expect(filterFrames(frames, { types: ['icon'] }, sources, none).map((f) => f.snapshotId)).toEqual(['s2']));
  it('filters by mark state', () => {
    const marks = marksOf(mark('s1', 'good'), mark('s2', 'bad', 'old'));
    expect(filterFrames(frames, { mark: ['unmarked', 'changed'] }, sources, marks).map((f) => f.snapshotId)).toEqual(['s2', 's3']);
  });
});

describe('groupFrames', () => {
  it('orders arrangements by the fixed order and keeps input order inside', () => {
    const frames = [frame('s1', { arrangement: 'free' }), frame('s2', { arrangement: 'one' }), frame('s3', { arrangement: 'hub' }), frame('s4', { arrangement: 'one' })];
    const sections = groupFrames(frames, 'arrangement', sources, none);
    expect(sections.map((s) => s.title)).toEqual(['one', 'hub', 'free']);
    expect(sections[0]?.frames.map((f) => f.snapshotId)).toEqual(['s2', 's4']);
  });
  it('orders counts numerically with 7+ last', () => {
    const frames = ['10', '7+', '2', '1'].map((bucket, i) => frame(`s${i}`, { countBucket: bucket }));
    expect(groupFrames(frames, 'countBucket', sources, none).map((s) => s.title)).toEqual(['1', '2', '7+', '10']);
  });
  it('lists a frame with several types only in its first', () => {
    const sections = groupFrames([frame('s1', { types: ['text', 'icon'] as never })], 'types', sources, none);
    expect(sections.map((s) => s.title)).toEqual(['text']);
  });
  it('orders other families alphabetically', () => {
    const frames = [frame('s1', { role: 'z' as never }), frame('s2', { role: 'a' as never })];
    expect(groupFrames(frames, 'role', sources, none).map((s) => s.title)).toEqual(['a', 'z']);
  });
  it('is empty for no frames', () => expect(groupFrames([], 'arrangement', sources, none)).toEqual([]));
});

describe('facetCounts', () => {
  it('counts frames per value, counting each type once', () => {
    const frames = [frame('s1', { types: ['text', 'text', 'icon'] as never }), frame('s2', { types: ['icon'] as never })];
    expect(Object.fromEntries(facetCounts(frames, 'types', sources, none))).toEqual({ text: 1, icon: 2 });
  });
  it('orders arrangement values', () => {
    const frames = [frame('s1', { arrangement: 'grid' }), frame('s2', { arrangement: 'row' }), frame('s3', { arrangement: 'row' })];
    expect([...facetCounts(frames, 'arrangement', sources, none)]).toEqual([['row', 2], ['grid', 1]]);
  });
});

describe('stepSelection', () => {
  const ids = ['a', 'b', 'c'];
  it('steps forward and back', () => {
    expect(stepSelection(ids, 'a', 1)).toBe('b');
    expect(stepSelection(ids, 'c', -1)).toBe('b');
  });
  it('clamps at the ends', () => {
    expect(stepSelection(ids, 'c', 5)).toBe('c');
    expect(stepSelection(ids, 'a', -5)).toBe('a');
  });
  it('starts at the first (or last) with nothing selected or a hidden selection', () => {
    expect(stepSelection(ids, null, 1)).toBe('a');
    expect(stepSelection(ids, 'gone', -1)).toBe('c');
  });
  it('is null for an empty list', () => expect(stepSelection([], 'a', 1)).toBeNull());
});
