import { describe, expect, it } from 'vitest';
import { freeFaults } from '../free/faults';
import { assembleFreeStory } from '../free/story';

type Json = Record<string, unknown>;

const segments = [
  { id: 's1', text: 'Two teams start the year.' },
  { id: 's2', text: 'By spring they have changed places.' },
];
const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const box = (x: number, y: number, width = 400, height = 400) => ({ x, y, width, height, opacity: 1 });
const icon = (id: string, name: string) => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });

/** Two icons side by side in p1; `second` is the states of p2; one move p1 → p2. */
const answer = (second: Json, extra: { durationSeconds?: number; beats?: Json[] } = {}): Json => ({
  elements: [icon('red', 'users'), icon('blue', 'rocket')],
  snapshots: [
    { id: 'p1', title: 'Start', kind: 'key', camera, states: { red: box(360, 340), blue: box(1160, 340) } },
    { id: 'p2', title: 'Spring', kind: 'key', camera, states: second },
  ],
  scenes: [{ id: 'main', title: 'Teams', beats: extra.beats ?? [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }] }],
  transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: extra.durationSeconds ?? 1.2, ease: 'settle', path: 'straight' }],
});

const STILL = { red: box(360, 340), blue: box(1160, 340) };
const SWAPPED = { red: box(1160, 340), blue: box(360, 340) };

const faultsOf = (value: Json, scope?: 'story' | 'stills'): string[] => assembleFreeStory(value, segments, 'scope', scope ? { faults: scope } : {}).faults;

describe('freeFaults: the fault scope', () => {
  it('reports a long move as a silence by default, not with stills', () => {
    const long = answer(STILL, { durationSeconds: 3.5 });
    expect(faultsOf(long).some((fault) => fault.startsWith('Silence of '))).toBe(true);
    expect(faultsOf(long, 'story')).toEqual(faultsOf(long));
    expect(faultsOf(long, 'stills').some((fault) => fault.startsWith('Silence of '))).toBe(false);
  });

  it('reports a crossing by default, not with stills', () => {
    const swap = answer(SWAPPED);
    expect(faultsOf(swap).some((fault) => fault.startsWith('Motion:'))).toBe(true);
    expect(faultsOf(swap, 'stills').some((fault) => fault.startsWith('Motion:'))).toBe(false);
  });

  it('keeps the segment, overlap and cut-off faults with stills', () => {
    const unspoken = answer(STILL, { beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] });
    const overlap = answer({ red: box(360, 340), blue: box(500, 340) });
    const cut = answer({ red: box(360, 340), blue: box(1700, 340) });
    expect(faultsOf(unspoken, 'stills').join('\n')).toContain('no beat speaks: s2');
    expect(faultsOf(overlap, 'stills').join('\n')).toMatch(/Picture "Spring": "red" and "blue" overlap by \d+%/);
    expect(faultsOf(cut, 'stills').join('\n')).toMatch(/Picture "Spring": "blue" is \d+% outside the view/);
  });

  it('gives the same faults through freeFaults with the scope as its last argument', () => {
    const { project } = assembleFreeStory(answer(SWAPPED, { durationSeconds: 3.5 }), segments, 'scope');
    if (project === null) throw new Error('no project');
    const all = freeFaults(project, segments);
    const stills = freeFaults(project, segments, new Set(), new Map(), undefined, 'stills');
    expect(stills).toEqual(all.filter((fault) => !fault.startsWith('Motion:') && !fault.startsWith('Silence of ')));
  });
});
