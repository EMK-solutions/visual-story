import { describe, expect, it } from 'vitest';
import { assembleFreeScene } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';
import { spanGain, spreadPlaces } from '../free/panel-size';
import { resolveWorldStates } from '../nesting';
import type { Box } from '../verbs/arrange';
import type { Element, ElementState } from '../types';

/** TM P8.3, D4: a panel whose box has another shape than its units keeps its children's sizes. */

const text = (id: string, style = 'title'): Element => ({ id, content: { kind: 'text', text: 'Words', style } }) as Element;
const icon = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:users' } }) as Element;
/** A box in units as fractions of `units`. */
const share = (box: Box, units: { width: number; height: number }): Box => ({ x: box.x / units.width, y: box.y / units.height, width: box.width / units.width, height: box.height / units.height });

describe('spanGain', () => {
  it('gives the share of the extra length a span gets, by the thirds of its edges', () => {
    expect(spanGain(20, 460, 480)).toBe(1);
    expect(spanGain(250, 350, 600)).toBe(0);
    expect(spanGain(40, 160, 300)).toBe(0.5);
    expect(spanGain(0, 200, 600)).toBe(0);
  });
});

describe('spreadPlaces', () => {
  const units = { width: 600, height: 200 };
  const paper = { width: 1200, height: 200 };
  const spread = (children: Array<{ element: Element; box: Box }>, size = units, to = paper) =>
    spreadPlaces(children.map(({ element, box }) => ({ element, place: share(box, size) })), size, to);

  it('widens a title towards the far side and keeps an icon at its distance from its side', () => {
    const title = { x: 110, y: 22, width: 474, height: 66 };
    const out = spread([{ element: text('title'), box: title }, { element: icon('icon'), box: { x: 16, y: 16, width: 78, height: 78 } }]);
    expect(out.get('title')?.x).toBeCloseTo(110 / 1200, 12);
    expect(out.get('title')?.width).toBeCloseTo(1074 / 1200, 12);
    expect(out.get('title')?.y).toBe(share(title, units).y);
    expect(out.get('title')?.height).toBe(share(title, units).height);
    expect(out.get('icon')?.x).toBeCloseTo(16 / 1200, 12);
    expect(out.get('icon')?.width).toBeCloseTo(78 / 1200, 12);
  });

  it('maps a centred title by both sides and a middle text by the middle', () => {
    const out = spread([{ element: text('wide'), box: { x: 150, y: 22, width: 300, height: 66 } }, { element: text('mid'), box: { x: 250, y: 100, width: 100, height: 66 } }]);
    expect(out.get('wide')?.x).toBeCloseTo(150 / 1200, 12);
    expect(out.get('wide')?.width).toBeCloseTo(900 / 1200, 12);
    expect(out.get('mid')?.x).toBeCloseTo(550 / 1200, 12);
    expect(out.get('mid')?.width).toBeCloseTo(100 / 1200, 12);
  });

  it('keeps the children of a card that fills its row where they were, centred, when none can grow on the height', () => {
    const card = { width: 400, height: 420 };
    const tall = { width: 404, height: 770 };
    const scale = 404 / 400;
    const iconBox = { x: 110, y: 40, width: 180, height: 180 };
    const nameBox = { x: 20, y: 240, width: 360, height: 100 };
    const out = spread([{ element: icon('icon'), box: iconBox }, { element: text('name'), box: nameBox }], card, tall);
    for (const [id, box] of [['icon', iconBox], ['name', nameBox]] as const) {
      expect((out.get(id)?.y ?? 0) * tall.height).toBeCloseTo(tall.height / 2 + (box.y - card.height / 2) * scale, 9);
      expect((out.get(id)?.height ?? 0) * tall.height).toBeCloseTo(box.height * scale, 9);
    }
    expect(out.get('icon')?.x).toBe(share(iconBox, card).x);
  });

  it('lets a body take the new height', () => {
    const out = spread([{ element: text('body', 'body'), box: { x: 40, y: 40, width: 920, height: 120 } }], { width: 1000, height: 300 }, { width: 1000, height: 600 });
    expect(out.get('body')?.y).toBeCloseTo(40 / 600, 12);
    expect(out.get('body')?.height).toBeCloseTo(270 / 600, 12);
  });

  it('keeps every place as written on paper of the units’ shape', () => {
    const title = share({ x: 110, y: 22, width: 474, height: 66 }, units);
    const out = spreadPlaces([{ element: text('title'), place: title }], units, { width: 900, height: 300 });
    expect(out.get('title')).toEqual(title);
  });

  it('never makes two children overlap that did not in the units', () => {
    const boxes = [0, 1, 2, 3, 4].map((index) => ({ element: index % 2 === 0 ? text(`t${index}`) : icon(`i${index}`), box: { x: 10 + index * 118, y: 20, width: 100, height: 100 } }));
    const out = spread(boxes, units, { width: 1800, height: 200 });
    const spans = boxes.map(({ element }) => out.get(element.id) as Box).sort((a, b) => a.x - b.x);
    spans.slice(1).forEach((box, index) => expect(box.x).toBeGreaterThanOrEqual((spans[index]?.x ?? 0) + (spans[index]?.width ?? 0) - 1e-12));
  });
});

const camera = { x: 0, y: 0, width: 1920, height: 1080 };
const iconAndName = (id: string, width = 400, height = 400) => ({
  id,
  tone: 'primary',
  content: {
    kind: 'panel',
    width,
    height,
    paper: 'dark',
    children: [
      { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users' }, box: { x: 110, y: 40, width: 180, height: 180 } },
      { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 260, width: 360, height: 100 } },
    ],
  },
});

function freeScene(elements: unknown[], snapshots: Array<Record<string, unknown>>) {
  return {
    title: 'Panels',
    elements,
    snapshots: snapshots.map((snapshot, index) => ({ id: `p${index + 1}`, title: `Panels ${index + 1}`, kind: 'key', camera, states: {}, ...snapshot })),
    beats: snapshots.map((_, index) => ({ id: `b${index + 1}`, snapshotId: `p${index + 1}`, speechSegmentId: `s${index + 1}` })),
    transitions: snapshots.slice(1).map((_, index) => ({ id: `t${index + 1}`, fromSnapshotId: `p${index + 1}`, toSnapshotId: `p${index + 2}`, durationSeconds: 1 })),
  };
}

/** The world boxes of the first picture of an expanded free scene. */
function worldOf(scene: Record<string, unknown>, index = 0): Record<string, ElementState> {
  const expanded = expandFreeScene(scene);
  expect(expanded.faults).toEqual([]);
  const snapshots = expanded.scene.snapshots as Array<{ states: Record<string, ElementState> }>;
  return resolveWorldStates(expanded.scene.elements as Element[], snapshots[index]?.states ?? {});
}

const isSquare = (state: ElementState | undefined) => expect((state?.width ?? 0) / (state?.height ?? 1)).toBeCloseTo(1, 9);

describe('panels whose box has another shape than their units (end to end)', () => {
  it('keeps an icon square in a slot wider than the panel', () => {
    const slots = { ids: ['team'], area: { x: 100, y: 100, width: 1500, height: 400 }, aspect: 3, placeholders: false };
    const world = worldOf(freeScene([iconAndName('team')], [{ slots }]));
    expect((world.team?.width ?? 0) / (world.team?.height ?? 1)).toBeCloseTo(3, 6);
    isSquare(world['team-icon']);
  });

  it('keeps an icon square in a free box of an area', () => {
    const world = worldOf(freeScene([iconAndName('team')], [{ areas: { template: 'main' }, contents: { main: { free: { team: { x: 0, y: 0, width: 1, height: 0.4 } } } } }]));
    expect((world.team?.width ?? 0) / (world.team?.height ?? 1)).toBeGreaterThan(1.5);
    isSquare(world['team-icon']);
  });

  it('keeps the icon of a panel inside a stretched panel square', () => {
    const outer = { id: 'outer', content: { kind: 'panel', width: 1000, height: 400, paper: 'light', children: [{ ...iconAndName('inner'), box: { x: 600, y: 0, width: 400, height: 400 } }] } };
    const world = worldOf(freeScene([outer], [{ states: { outer: { x: 0, y: 0, width: 1800, height: 400 } } }]));
    isSquare(world['inner-icon']);
    expect(world['inner-icon']?.width).toBeCloseTo(180, 6);
  });

  it('gives no shape fault when a panel changes its shape between two key pictures', () => {
    const scene = freeScene([iconAndName('team')], [{ states: { team: { x: 100, y: 100, width: 400, height: 400, opacity: 1 } } }, { states: { team: { x: 100, y: 100, width: 600, height: 400, opacity: 1 } } }]);
    const { project, faults } = assembleFreeScene(scene, [{ id: 's1', text: 'A team.' }, { id: 's2', text: 'The same team, wider.' }], 'panels');
    expect(project).not.toBeNull();
    expect(faults.filter((fault) => fault.includes('changes its shape'))).toEqual([]);
  });
});
