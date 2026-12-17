import { assembleFreeProject, freeSegments } from '@visual-flow/story-core';

const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const box = (x: number, y: number) => ({ x, y, width: 400, height: 80, opacity: 1 });

/** Key one, an interim, key two, key three; three speech segments, the interim shares the second one. */
export function inventedProject() {
  const segments = freeSegments('One thing first.\nThen the second thing.\nAt last the third thing.');
  const answer = {
    elements: [{ id: 'note', content: { kind: 'text', text: 'Sales', style: 'caption', align: 'center' } }],
    snapshots: [
      { id: 'p1', title: 'One', kind: 'key', camera, states: { note: box(760, 300) } },
      { id: 'p2', title: 'Between', kind: 'interim', camera, states: { note: box(760, 400) } },
      { id: 'p3', title: 'Two', kind: 'key', camera, states: { note: box(760, 500) } },
      { id: 'p4', title: 'Three', kind: 'key', camera, states: { note: box(760, 600) } },
    ],
    scenes: [
      {
        id: 'main',
        title: 'Things',
        beats: [
          { id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' },
          { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' },
          { id: 'b3', snapshotId: 'p3', speechSegmentId: 's2' },
          { id: 'b4', snapshotId: 'p4', speechSegmentId: 's3' },
        ],
      },
    ],
    transitions: [
      { id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 0.6, ease: 'settle', path: 'straight' },
      { id: 't2', fromSnapshotId: 'p2', toSnapshotId: 'p3', durationSeconds: 0.6, ease: 'settle', path: 'straight' },
      { id: 't3', fromSnapshotId: 'p3', toSnapshotId: 'p4', durationSeconds: 1.2, ease: 'settle', path: 'straight' },
    ],
  };
  const result = assembleFreeProject(answer, segments, 'judge-test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
}
