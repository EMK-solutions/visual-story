import { describe, expect, it } from 'vitest';
import { readRenamedField } from '../free/aliases';
import { expandFreeScene } from '../free/helpers';

type Json = Record<string, unknown>;
const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const area = { x: 100, y: 100, width: 1000, height: 300 };
const seats = ['a', 'b', 'c'];
const icon = (id: string): Json => ({ id, tone: 'primary', content: { kind: 'icon', icon: 'lucide:armchair', shape: 'rounded' } });
const elements = [...seats.map(icon), { id: 'plan', content: { kind: 'icon', icon: 'lucide:map', shape: 'circle' } }];

function scene(snapshots: Json[], beat: Json = { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2', 's3'] }): Json {
  return {
    title: 'Aliases',
    mode: 'free',
    elements,
    snapshots: snapshots.map((snapshot, index) => ({ id: `p${index + 1}`, title: `p${index + 1}`, kind: 'key', camera, states: {}, ...snapshot })),
    beats: snapshots.length === 1 ? [beat] : snapshots.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })),
    transitions: snapshots.slice(1).map((_, index) => ({ id: `t${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: `p${index + 2}`, durationSeconds: 1.5 })),
  };
}

describe.each([
  ['reveal', 'build'],
  ['slots', 'fill'],
] as const)('readRenamedField %s / %s', (field, old) => {
  const where = 'Snapshot "p1"';
  it('reads neither', () => {
    expect(readRenamedField({}, field, where)).toEqual({ value: undefined, written: field, faults: [] });
  });
  it('reads the v3 name', () => {
    expect(readRenamedField({ [field]: { a: 1 } }, field, where)).toEqual({ value: { a: 1 }, written: field, faults: [] });
  });
  it('reads the old name and says it was written', () => {
    expect(readRenamedField({ [old]: { a: 1 } }, field, where)).toEqual({ value: { a: 1 }, written: old, faults: [] });
  });
  it('takes the v3 field and faults when both are there', () => {
    expect(readRenamedField({ [field]: { a: 1 }, [old]: { a: 2 } }, field, where)).toEqual({
      value: { a: 1 },
      written: field,
      faults: [`Snapshot "p1": write "${field}" only; "${old}" is its old name.`],
    });
  });
});

describe('free answers under the old and the new names', () => {
  it('reads build like reveal', () => {
    const steps = { steps: ['plan', 'a', 'b'], reflow: true };
    expect(expandFreeScene(scene([{ build: steps }]))).toEqual(expandFreeScene(scene([{ reveal: steps }])));
  });

  it('reads fill like slots', () => {
    const spec = { ids: seats, capacity: 6, count: 3, columns: 3, area };
    const old = expandFreeScene(scene([{ fill: { ...spec, count: 1 } }, { fill: spec }]));
    expect(old.faults).toEqual([]);
    expect(old).toEqual(expandFreeScene(scene([{ slots: { ...spec, count: 1 } }, { slots: spec }])));
  });

  it('names the field as it was written', () => {
    expect(expandFreeScene(scene([{ build: { steps: ['plan'] } }])).faults).toContain('Snapshot "p1": build needs at least two steps.');
    expect(expandFreeScene(scene([{ reveal: { steps: ['plan'] } }])).faults).toContain('Snapshot "p1": reveal needs at least two steps.');
    expect(expandFreeScene(scene([{ slots: { ids: ['a'], area, aspect: 0 } }])).faults).toContain(
      'Snapshot "p1": slots: "aspect" must be a number from 0.1 to 20 (width ÷ height of a slot) or "cell".',
    );
  });

  it('faults when both names are written', () => {
    const steps = { steps: ['plan', 'a', 'b'] };
    expect(expandFreeScene(scene([{ build: steps, reveal: steps }])).faults).toContain('Snapshot "p1": write "reveal" only; "build" is its old name.');
  });

  it('does not count a reveal that is not an object as written', () => {
    expect(expandFreeScene(scene([{ reveal: null }])).faults).toEqual([]);
    expect(expandFreeScene(scene([{ reveal: 'one-by-one' }])).faults).toEqual([]);
    expect(expandFreeScene(scene([{ reveal: 3 }])).faults).toEqual([]);
  });

  it('reads build when reveal is null', () => {
    const out = expandFreeScene(scene([{ build: { steps: ['a', 'b'] }, reveal: null }], { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }));
    expect(out.faults).toEqual([]);
    expect(out.scene.snapshots as Json[]).toHaveLength(2);
  });

  it('keeps none of the helper fields in the expanded snapshots', () => {
    const spec = { ids: seats, area };
    const expanded = [
      expandFreeScene(scene([{ reveal: { steps: ['plan', 'a', 'b'] }, slots: spec }])),
      expandFreeScene(scene([{ build: { steps: ['plan', 'a', 'b'] }, fill: spec }])),
    ];
    for (const { scene: out } of expanded) {
      for (const snapshot of out.snapshots as Json[]) expect(Object.keys(snapshot).filter((key) => ['reveal', 'build', 'slots', 'fill'].includes(key))).toEqual([]);
    }
  });

  it('keeps the ids of the steps and their moves', () => {
    const { scene: out } = expandFreeScene(scene([{ reveal: { steps: ['plan', 'a', 'b'] } }]));
    expect((out.snapshots as Json[]).map((snapshot) => snapshot.id)).toEqual(['p1--step-1', 'p1--step-2', 'p1']);
    expect((out.transitions as Json[]).map((move) => move.id)).toEqual(['p1--build-1', 'p1--build-2']);
  });
});
