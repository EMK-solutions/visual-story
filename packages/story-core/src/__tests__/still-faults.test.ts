import { describe, expect, it } from 'vitest';
import { cameraShapeFaults, stillFaults, textOverlapFaults } from '../free/still-faults';
import { DEMO_FRAME, SCHEMA_VERSION, type Camera, type Element, type ElementState, type Project, type Snapshot } from '../types';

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

const box = (x: number, y: number, width: number, height: number): ElementState => ({ x, y, width, height, opacity: 1 });
const text = (id: string, words: string, parentId?: string): Element => ({ id, content: { kind: 'text', text: words, style: 'body', align: 'left' }, ...(parentId ? { parentId } : {}) });

/** One story of the given elements and stills. */
function stills(elements: Element[], snapshots: Snapshot[]): Project {
  const base = withCamera();
  const beats = snapshots.map((snapshot, index) => ({ id: `b${index}`, snapshotId: snapshot.id, speechSegmentId: 's1' }));
  return { ...base, story: { ...base.story, elements, snapshots, scenes: { sc: { id: 'sc', beats } } } };
}

describe('textOverlapFaults (review of P5, V1)', () => {
  it('faults a text that covers another text or an icon by more than a fifth of the smaller box', () => {
    const elements = [text('door', 'Door'), text('hall', 'Hall'), { id: 'cable', content: { kind: 'icon', icon: 'lucide:cable' } } as Element];
    const project = stills(elements, [{ id: 'p1', title: 'The hall', states: { door: box(100, 100, 240, 110), hall: box(150, 120, 240, 110), cable: box(800, 100, 150, 150) } }]);
    expect(textOverlapFaults(project)).toEqual(['Picture "The hall": texts overlap: "door" and "hall".']);
  });

  it('accepts a small overlap, an icon on an icon and an element not seen', () => {
    const elements = [text('a', 'A'), text('b', 'B'), { id: 'i', content: { kind: 'icon', icon: 'lucide:box' } } as Element, { id: 'j', content: { kind: 'icon', icon: 'lucide:box' } } as Element];
    const project = stills(elements, [{ id: 'p1', title: 'One', states: { a: box(0, 0, 200, 100), b: box(180, 0, 200, 100), i: box(500, 500, 100, 100), j: box(520, 500, 100, 100) } }, { id: 'p2', title: 'Two', states: { a: box(0, 0, 200, 100), b: { ...box(0, 0, 200, 100), opacity: 0 } } }]);
    expect(textOverlapFaults(project)).toEqual([]);
  });

  it('accepts two parts of one panel and a part on its parent', () => {
    const panel: Element = { id: 'panel', content: { kind: 'text', text: 'Panel', style: 'body', align: 'left' } };
    const project = stills([panel, text('name', 'Name', 'panel'), text('words', 'Words', 'panel')], [{ id: 'p1', title: 'One', states: { panel: box(0, 0, 400, 300), name: box(20, 20, 300, 100), words: box(40, 40, 300, 100) } }]);
    expect(textOverlapFaults(project)).toEqual([]);
  });

  it('counts a lane\'s title as a text in the lane\'s top left corner, also in an interim still', () => {
    const lane: Element = { id: 'hall', content: { kind: 'lane', title: 'Ground floor' } };
    const project = stills([lane, text('door', 'Door')], [{ id: 'p1', title: 'Step', kind: 'interim', states: { hall: box(100, 700, 1800, 500), door: box(140, 740, 240, 110) } }]);
    expect(textOverlapFaults(project)).toEqual(['Picture "Step": texts overlap: "hall" and "door".']);
    expect(stillFaults(project)).toEqual(['Picture "Step": texts overlap: "hall" and "door".']);
  });
});
