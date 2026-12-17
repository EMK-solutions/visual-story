import { describe, expect, it } from 'vitest';
import { cameraShapeFaults } from '../free/still-faults';
import { DEMO_FRAME, SCHEMA_VERSION, type Camera, type Project } from '../types';

/** One still with the given camera. */
function withCamera(camera?: Camera): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: [{ id: 'a', content: { kind: 'icon', icon: 'lucide:box' } }],
      snapshots: [{ id: 'p1', title: 'One', states: { a: { x: 100, y: 100, width: 200, height: 200, opacity: 1 } }, ...(camera ? { camera } : {}) }],
      sceneIds: ['sc'],
      scenes: { sc: { id: 'sc', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
}

describe('cameraShapeFaults (review of P5, nit 1)', () => {
  it('accepts a camera of the frame\'s shape, within a unit, and a still without a camera', () => {
    expect(cameraShapeFaults(withCamera())).toEqual([]);
    expect(cameraShapeFaults(withCamera({ x: 0, y: 0, width: 960, height: 540 }))).toEqual([]);
    expect(cameraShapeFaults(withCamera({ x: 0, y: 0, width: 1000, height: 563 }))).toEqual([]);
  });

  it('faults a camera of another shape', () => {
    expect(cameraShapeFaults(withCamera({ x: 800, y: 300, width: 960, height: 720 }))).toEqual([
      'Picture "One": a camera keeps the frame\'s shape (height = width × 9/16); this one is 960 × 720.',
    ]);
  });
});
