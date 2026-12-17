import { describe, expect, it } from 'vitest';
import { storylineOutline } from '../outline';
import type { Project } from '../types';

const box = { x: 0, y: 0, width: 100, height: 100, opacity: 1 };
const project = {
  schemaVersion: 2,
  id: 'p',
  title: 'Passes',
  frame: { designWidth: 1920, designHeight: 1080, aspect: '16:9' },
  speech: { segments: [{ id: 's1', text: 'One.' }, { id: 's2', text: 'Two.' }] },
  story: {
    id: 'st',
    title: 'Passes',
    elements: [{ id: 'a', content: { kind: 'text', text: 'A' } }],
    snapshots: [
      { id: 'k1', title: 'First', states: { a: box } },
      { id: 'i1', title: 'On the way', kind: 'interim', states: { a: { ...box, x: 200 } } },
      { id: 'k2', title: 'Second', states: { a: { ...box, x: 400 } } },
    ],
    sceneIds: ['main'],
    scenes: { main: { id: 'main', title: 'Main', beats: [{ id: 'b1', snapshotId: 'k1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'k2', speechSegmentId: 's2' }] } },
    transitions: [{ id: 't1', fromSnapshotId: 'k1', toSnapshotId: 'k2', durationSeconds: 1, via: [{ snapshotId: 'i1', durationSeconds: 0.5 }] }],
  },
} as unknown as Project;

describe('storylineOutline passes', () => {
  it('lists an interim snapshot a move passes through, at the moment it passes it', () => {
    const outline = storylineOutline(project);
    const firstHold = outline.scenes[0].beats[0];
    expect(outline.passes).toEqual([{ snapshotId: 'i1', title: 'On the way', timeSeconds: firstHold.startSeconds + firstHold.durationSeconds + 0.5 }]);
  });

  it('lists none when no move has a via', () => {
    const plain = { ...project, story: { ...project.story, transitions: [{ id: 't1', fromSnapshotId: 'k1', toSnapshotId: 'k2', durationSeconds: 1 }] } } as Project;
    expect(storylineOutline(plain).passes).toEqual([]);
  });
});
