import { describe, expect, it } from 'vitest';
import { areaFaults } from '../areas/checks';
import type { SnapshotArea } from '../areas/types';
import { DEMO_FRAME, SCHEMA_VERSION, type ElementState, type Project, type Snapshot } from '../types';

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const at = (x: number, y: number, width: number, height: number, opacity = 1): ElementState => ({ x, y, width, height, opacity });

const ASIDE = box(80, 80, 430, 920);
const MAIN = box(550, 80, 1290, 920);

const leaves = (asideIds: string[], mainIds: string[]): SnapshotArea[] => [
  { name: 'aside', role: 'aside', level: 1, box: ASIDE, ids: asideIds },
  { name: 'main', role: 'main', level: 1, box: MAIN, ids: mainIds },
];

function projectWith(snapshots: Snapshot[]): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'The plan.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: [
        { id: 'a', content: { kind: 'icon', icon: 'lucide:star' } },
        { id: 'b', content: { kind: 'icon', icon: 'lucide:star' } },
        { id: 'panel', content: { kind: 'plate' } },
        { id: 'kid', parentId: 'panel', content: { kind: 'icon', icon: 'lucide:star' } },
      ],
      snapshots,
      sceneIds: ['scene-1'],
      scenes: { 'scene-1': { id: 'scene-1', beats: snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: snapshot.id, speechSegmentId: 's1' })) } },
      transitions: [],
    },
  };
}

const picture = (states: Record<string, ElementState>, areas?: SnapshotArea[], extra: Partial<Snapshot> = {}): Snapshot => ({ id: 'p1', title: 'Plan', states, ...(areas ? { areas } : {}), ...extra });

describe('areaFaults', () => {
  it('finds nothing when every leaf holds what it lists, inside it', () => {
    expect(areaFaults(projectWith([picture({ a: at(100, 100, 300, 300), b: at(600, 100, 600, 600) }, leaves(['a'], ['b']))]))).toEqual([]);
  });

  it('names an empty main with the role message', () => {
    expect(areaFaults(projectWith([picture({ a: at(100, 100, 300, 300) }, leaves(['a'], []))]))).toEqual([
      'Picture "Plan": the area "main" is empty. A main replaces what it held: place elements in it, or leave the area out.',
    ]);
  });

  it('names an empty aside with the plain message', () => {
    expect(areaFaults(projectWith([picture({ b: at(600, 100, 600, 600) }, leaves([], ['b']))]))).toEqual([
      'Picture "Plan": the area "aside" is empty. Place elements in it, or leave the area out.',
    ]);
  });

  it('counts a leaf whose only element is at opacity 0.3 as empty', () => {
    const faults = areaFaults(projectWith([picture({ a: at(100, 100, 300, 300, 0.3), b: at(600, 100, 600, 600) }, leaves(['a'], ['b']))]));
    expect(faults).toEqual(['Picture "Plan": the area "aside" is empty. Place elements in it, or leave the area out.']);
  });

  it('does not check an interim snapshot', () => {
    expect(areaFaults(projectWith([picture({}, leaves([], []), { kind: 'interim' })]))).toEqual([]);
  });

  it('lets 1% outside pass and names 10% with its share', () => {
    // a: 400 wide, 4 (1%) or 40 (10%) of it left of the aside.
    expect(areaFaults(projectWith([picture({ a: at(76, 100, 400, 300), b: at(600, 100, 600, 600) }, leaves(['a'], ['b']))]))).toEqual([]);
    expect(areaFaults(projectWith([picture({ a: at(40, 100, 400, 300), b: at(600, 100, 600, 600) }, leaves(['a'], ['b']))]))).toEqual([
      'Picture "Plan": "a" reaches 10% outside its area "aside". Make it smaller, or give "aside" more room.',
    ]);
  });

  it('does not check a child of a panel by itself', () => {
    const states = { panel: at(100, 100, 400, 400), kid: at(0.8, 0.1, 0.6, 0.5), b: at(600, 100, 600, 600) };
    expect(areaFaults(projectWith([picture(states, leaves(['panel'], ['b']))]))).toEqual([]);
  });

  it('counts only shapes with a placeholder id as the placeholders of a slots leaf', () => {
    const withElements = (kind: 'shape' | 'icon'): Project => {
      const project = projectWith([picture({ a: at(100, 100, 300, 300), 'seats--slot-1': at(600, 100, 200, 200) }, leaves(['a'], []))]);
      const placeholder = kind === 'shape' ? { id: 'seats--slot-1', content: { kind: 'shape' as const, shape: 'rounded' as const } } : { id: 'seats--slot-1', content: { kind: 'icon' as const, icon: 'lucide:star' } };
      return { ...project, story: { ...project.story, elements: [...project.story.elements, placeholder] } };
    };
    expect(areaFaults(withElements('shape'))).toEqual([]);
    expect(areaFaults(withElements('icon'))).toEqual(['Picture "Plan": the area "main" is empty. A main replaces what it held: place elements in it, or leave the area out.']);
  });

  it('gives nothing for a snapshot without areas', () => {
    expect(areaFaults(projectWith([picture({ a: at(-500, 0, 300, 300) })]))).toEqual([]);
  });
});
