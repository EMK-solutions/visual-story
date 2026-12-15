import { describe, expect, it } from 'vitest';
import { USE_CASE_DEMO_IDS, useCaseStory } from '../fixtures/use-case-demos';
import { countBucket, frameLabels } from '../frame-labels';
import { DEMO_FRAME, SCHEMA_VERSION, type Camera, type Element, type ElementState, type Project, type SlotContent } from '../types';

const box = (x: number, y: number, width = 300, height = 200, opacity = 1): ElementState => ({ x, y, width, height, opacity });
const card = (id: string): Element => ({ id, content: { kind: 'icon-label', icon: 'star', label: id } });
const stat = (id: string): Element => ({ id, content: { kind: 'stat', value: 1, label: id } });

interface Still {
  states: Record<string, ElementState>;
  camera?: Camera;
}

function project(elements: Element[], stills: Still[]): Project {
  const snapshots = stills.map((still, index) => ({ id: `s${index}`, title: `T${index}`, ...still }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: snapshots.map((_, index) => ({ id: `p${index}`, text: 'Line.', durationSeconds: 2 })) },
    story: {
      id: 'story',
      elements,
      snapshots,
      sceneIds: ['sc'],
      scenes: { sc: { id: 'sc', beats: snapshots.map((snapshot, index) => ({ id: `b${index}`, snapshotId: snapshot.id, speechSegmentId: `p${index}` })) } },
      transitions: [],
    },
  };
}

const ids = (count: number): string[] => Array.from({ length: count }, (_, index) => `e${index}`);
const cards = (count: number): Element[] => ids(count).map(card);

function arrangementOf(states: Record<string, ElementState>, elements: Element[]): string {
  return frameLabels(project(elements, [{ states }]))[0].arrangement;
}

function placed(positions: Array<[number, number]>, size: [number, number] = [300, 200]): Record<string, ElementState> {
  return Object.fromEntries(positions.map(([x, y], index) => [`e${index}`, box(x, y, size[0], size[1])]));
}

describe('frameLabels arrangement', () => {
  it('labels one, pair and free', () => {
    expect(arrangementOf(placed([[100, 100]]), cards(1))).toBe('one');
    expect(arrangementOf(placed([[100, 100], [600, 100]]), cards(2))).toBe('pair');
    expect(arrangementOf({}, cards(1))).toBe('free');
  });

  it('labels row, column and grid', () => {
    expect(arrangementOf(placed([[100, 400], [600, 400], [1100, 400]]), cards(3))).toBe('row');
    expect(arrangementOf(placed([[800, 50], [800, 350], [800, 650]], [300, 200]), cards(3))).toBe('column');
    expect(arrangementOf(placed([[100, 100], [600, 100], [100, 500], [600, 500]]), cards(4))).toBe('grid');
  });

  it('labels a hub and a free picture', () => {
    const hub = { e0: box(700, 400, 500, 300), e1: box(200, 100, 200, 150), e2: box(1400, 100, 200, 150), e3: box(200, 800, 200, 150), e4: box(1400, 800, 200, 150) };
    expect(arrangementOf(hub, cards(5))).toBe('hub');
    expect(arrangementOf(placed([[100, 100], [700, 450], [1300, 200]]), cards(3))).toBe('free');
  });

  it('labels a flow of connected cards', () => {
    const elements: Element[] = [
      ...cards(3),
      { id: 'c0', content: { kind: 'connector', fromId: 'e0', toId: 'e1' } },
      { id: 'c1', content: { kind: 'connector', fromId: 'e1', toId: 'e2' } },
    ];
    const states = { ...placed([[100, 400], [600, 400], [1100, 400]]), c0: box(400, 480, 200, 20), c1: box(900, 480, 200, 20) };
    const labels = frameLabels(project(elements, [{ states }]))[0];
    expect(labels.arrangement).toBe('flow');
    expect(labels.count).toBe(3);
  });

  it('labels a scene when a backdrop drawing covers the camera', () => {
    const drawing: SlotContent = { kind: 'shape', shape: 'rect' };
    const elements: Element[] = [{ id: 'bg', content: drawing }, card('e0')];
    const labels = frameLabels(project(elements, [{ states: { bg: box(0, 0, 1920, 1080), e0: box(100, 100) } }]))[0];
    expect(labels.arrangement).toBe('scene');
    expect(labels.leadIds).toEqual(['e0']);
  });

  it('labels a map', () => {
    const elements: Element[] = [{ id: 'm', content: { kind: 'map', map: 'world' } }];
    const labels = frameLabels(project(elements, [{ states: { m: box(0, 0, 1920, 1080) } }]))[0];
    expect(labels.arrangement).toBe('map');
    expect(labels.types).toEqual(['map']);
  });
});

describe('frameLabels leads and types', () => {
  it('leaves out titles, captions and children of a card', () => {
    const elements: Element[] = [
      { id: 'title', content: { kind: 'text', text: 'Head', style: 'title' } },
      { id: 'cap', content: { kind: 'text', text: 'Cap', style: 'caption' } },
      { id: 'c', content: { kind: 'card', titleId: 'ct' } },
      { id: 'ct', parentId: 'c', content: { kind: 'text', text: 'Inside', style: 'title' } },
      { id: 'note', parentId: 'c', content: { kind: 'icon', icon: 'star' } },
      stat('n'),
    ];
    const states = { title: box(0, 0), cap: box(0, 0), c: box(100, 300), ct: box(0, 0, 1, 0.3), note: box(0, 0.5, 0.3, 0.3), n: box(700, 300) };
    const labels = frameLabels(project(elements, [{ states }]))[0];
    expect(labels.leadIds).toEqual(['c', 'n']);
    expect(labels.types).toEqual(['card', 'number']);
  });

  it('counts the children of a group, not the group', () => {
    const elements: Element[] = [{ id: 'g', content: { kind: 'group' } }, { ...card('e0'), parentId: 'g' }, { ...card('e1'), parentId: 'g' }];
    const labels = frameLabels(project(elements, [{ states: { g: box(100, 100, 800, 400), e0: box(0, 0, 0.4, 1), e1: box(0.5, 0, 0.4, 1) } }]))[0];
    expect(labels.leadIds).toEqual(['e0', 'e1']);
  });

  it('does not count an element below half opacity', () => {
    const labels = frameLabels(project(cards(2), [{ states: { e0: box(100, 100), e1: box(600, 100, 300, 200, 0.4) } }]))[0];
    expect(labels.leadIds).toEqual(['e0']);
  });
});

describe('frameLabels moves and roles', () => {
  const wide: Camera = { x: 0, y: 0, width: 1920, height: 1080 };
  const run = (stills: Still[], count = 3) => frameLabels(project(cards(count), stills));
  const one = (id: string, x = 100): Record<string, ElementState> => ({ [id]: box(x, 100) });

  it('names every kind of move', () => {
    expect(run([{ states: one('e0'), camera: wide }])[0].moveIn).toBe('first');
    expect(run([{ states: one('e0') }, { states: one('e0'), camera: { x: 0, y: 0, width: 800, height: 450 } }])[1].moveIn).toBe('zoom-in');
    expect(run([{ states: one('e0'), camera: { x: 0, y: 0, width: 800, height: 450 } }, { states: one('e0'), camera: wide }])[1].moveIn).toBe('zoom-out');
    expect(run([{ states: one('e0'), camera: { x: 0, y: 0, width: 1000, height: 560 } }, { states: one('e0'), camera: { x: 600, y: 0, width: 1000, height: 560 } }])[1].moveIn).toBe('travel');
    expect(run([{ states: one('e0') }, { states: { ...one('e0'), ...one('e1', 600) } }])[1].moveIn).toBe('grows');
    expect(run([{ states: one('e0') }, { states: one('e1') }])[1].moveIn).toBe('replace');
    expect(run([{ states: { ...one('e0'), ...one('e1', 600) } }, { states: { ...one('e1', 600), ...one('e2', 1100) } }])[1].moveIn).toBe('changes');
  });

  it('gives opening, detail, overview and closing roles', () => {
    const labels = run([
      { states: one('e0') },
      { states: one('e0'), camera: { x: 0, y: 0, width: 800, height: 450 } },
      { states: one('e0') },
      { states: one('e0') },
    ]);
    expect(labels.map(({ role }) => role)).toEqual(['opening', 'detail', 'overview', 'closing']);
  });

  it('lists key snapshots only, once, in story order', () => {
    const base = project(cards(1), [{ states: one('e0') }, { states: one('e0') }]);
    const story = { ...base.story, snapshots: base.story.snapshots.map((snapshot, index) => (index === 1 ? { ...snapshot, kind: 'interim' as const } : snapshot)) };
    expect(frameLabels({ ...base, story }).map(({ snapshotId, index }) => [snapshotId, index])).toEqual([['s0', 0]]);
  });
});

describe('countBucket', () => {
  it('caps at 7+', () => {
    expect([0, 1, 6, 7, 12].map(countBucket)).toEqual(['0', '1', '6', '7+', '7+']);
  });
});

describe('use case demos', () => {
  it.each(USE_CASE_DEMO_IDS)('labels every key snapshot of %s', (id) => {
    const demo = useCaseStory(id);
    const keys = new Set(
      demo.story.sceneIds.flatMap((sceneId) => demo.story.scenes[sceneId].beats.map(({ snapshotId }) => snapshotId))
        .filter((snapshotId) => (demo.story.snapshots.find((snapshot) => snapshot.id === snapshotId)?.kind ?? 'key') === 'key'),
    );
    expect(frameLabels(demo)).toHaveLength(keys.size);
  });
});
