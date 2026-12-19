import { describe, expect, it } from 'vitest';
import answer from '../../../../apps/story/frame-areas/fa-launch-review.answer.json';
import stored from '../../../../apps/story/frame-areas/fa-launch-review.project.json';
import words from '../../../../apps/story/frame-areas/fa-launch-review.narration.md?raw';
import { COMPACT_HEIGHT, compactPlacesIn } from '../areas/compact';
import { DESIGN_LIMITS } from '../free/design-faults';
import { assembleFreeScene, freeSegments } from '../free/assemble';
import { expandFreeScene } from '../free/helpers';
import { assembleFreeStory } from '../free/story';
import { withTextEdits } from '../free/text-fields';
import { DEFAULT_FONT_ID } from '../fonts';
import { estimateMeasurer, type TextMeasurer } from '../measure';
import { resolveWorldStates } from '../nesting';
import type { Element, Project } from '../types';
import type { Box } from '../verbs/arrange';
import { perCharMeasurer } from './measurer-helpers';

/** TM P8.9, D8: the compact look takes at most its cell; a long name is drawn smaller, then cut, never the panel. */

type Json = Record<string, unknown>;

const panel = (id: string, children: Element[]): Element[] => [{ id, tone: 'primary', content: { kind: 'group' } }, ...children.map((child) => ({ ...child, parentId: id }))];
const iconChild = (id: string): Element => ({ id, content: { kind: 'icon', icon: 'lucide:users', shape: 'rounded' } });
const textChild = (id: string, text: string, lines?: 2): Element => ({ id, content: { kind: 'text', text, style: 'title', align: 'center', ...(lines ? { lines } : {}) } });
const close = (box: Box | undefined, expected: Box): void => {
  for (const key of ['x', 'y', 'width', 'height'] as const) expect(box?.[key], key).toBeCloseTo(expected[key], 9);
};

describe('compactPlacesIn (D8)', () => {
  const NAV = 378.4;
  const elements = panel('p', [iconChild('p-icon'), textChild('p-name', 'Audience and partners'), textChild('p-note', 'More')]);
  const of = (els: Element[], box: { width: number; height: number }) => compactPlacesIn(els[0] as Element, els, box);

  it('lays the row out in a box as high as the compact look', () => {
    const look = of(elements, { width: NAV, height: COMPACT_HEIGHT });
    close(look?.places.get('p-icon'), { x: 16 / NAV, y: 16 / 110, width: 78 / NAV, height: 78 / 110 });
    close(look?.places.get('p-name'), { x: 110 / NAV, y: 22 / 110, width: (NAV - 126) / NAV, height: 66 / 110 });
    expect(look?.hidden).toEqual(['p-note']);
  });

  it('makes the row as low as its box: half as high, a 39 icon', () => {
    const box = { width: NAV, height: 55 };
    const icon = of(elements, box)?.places.get('p-icon');
    expect((icon?.width ?? 0) * box.width).toBeCloseTo(39, 9);
    expect((icon?.height ?? 0) * box.height).toBeCloseTo(39, 9);
  });

  it('starts the text at 16 without an icon, and is null for a first text in two lines', () => {
    const named = panel('q', [textChild('q-name', 'Audience')]);
    expect((of(named, { width: NAV, height: 110 })?.places.get('q-name')?.x ?? 0) * NAV).toBeCloseTo(16, 9);
    expect(of(panel('r', [iconChild('r-icon'), textChild('r-name', 'Audience', 2)]), { width: NAV, height: 110 })).toBeNull();
  });
});

const segments = freeSegments(words);
const LONG = 'Audience and partners';
const FIFTY = 'Audience, partners and team leads in every region!';

/** Launch review with `audience` named `name`, laid out with `measurer`. */
function launchReview(name: string, measurer: TextMeasurer) {
  const edited = withTextEdits(answer, { 'elements/#audience/with/name': name });
  const result = assembleFreeStory(edited, segments, 'fa-launch-review', { measurer });
  const expanded = expandFreeScene(edited as Json, { measuring: { measurer, font: DEFAULT_FONT_ID }, requirePanelTypes: true });
  return { ...result, compact: expanded.compact ?? {} };
}

describe('Launch review with a long first name (D8)', () => {
  it('has a 50-letter name to try', () => {
    expect(FIFTY).toHaveLength(50);
  });

  it('is the stored project with its own name', () => {
    const { project, faults } = launchReview('Audience', estimateMeasurer);
    expect(faults).toEqual([]);
    expect(JSON.parse(JSON.stringify(project))).toEqual(stored);
  });

  const cases: Array<[string, string, TextMeasurer]> = [
    ['"Audience and partners", the estimate', LONG, estimateMeasurer],
    ['"Audience and partners", 0.507 em per letter', LONG, perCharMeasurer(0.507)],
    ['50 letters, the estimate', FIFTY, estimateMeasurer],
    ['50 letters, 0.507 em per letter', FIFTY, perCharMeasurer(0.507)],
  ];

  it.each(cases)('keeps the compact panel 110 high and as wide as its cell, and cuts the name at 56: %s', (_name, name, measurer) => {
    const { project, faults, compact } = launchReview(name, measurer);
    const pictures = Object.entries(compact).filter(([id, ids]) => ids.includes('audience') && (project as Project).story.snapshots.some((snapshot) => snapshot.id === id && snapshot.kind !== 'interim'));
    expect(pictures.length).toBeGreaterThan(0);
    for (const [snapshotId] of pictures) {
      const snapshot = (project as Project).story.snapshots.find((each) => each.id === snapshotId);
      const unit = (snapshot?.camera?.width ?? 1920) / 1920;
      const nav = snapshot?.areas?.find((area) => area.name === 'nav')?.box;
      const world = resolveWorldStates((project as Project).story.elements, snapshot?.states ?? {});
      expect(world.audience?.height, snapshotId).toBeCloseTo(COMPACT_HEIGHT * unit, 6);
      expect(world.audience?.width, snapshotId).toBeCloseTo(nav?.width ?? 0, 6);
      expect(world['audience--icon']?.width, snapshotId).toBeCloseTo(78 * unit, 6);
      expect((world['audience--name']?.height ?? 0) / unit, snapshotId).toBeCloseTo(DESIGN_LIMITS.panelTextHeight, 0);
    }
    expect(faults.some((fault) => fault.includes('text cut off') && fault.includes('"audience--name"'))).toBe(true);
    expect(faults.filter((fault) => fault.includes('too small to read') || fault.includes('too small for their icons'))).toEqual([]);
  });
});

describe('a compact panel in a cell lower than its row (D8)', () => {
  const topic = (id: string): Json => ({
    id,
    tone: 'primary',
    content: { kind: 'panel', type: 'card', width: 400, height: 300, paper: 'dark', children: [
      { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users', shape: 'rounded' }, box: { x: 130, y: 20, width: 140, height: 140 } },
      { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 170, width: 360, height: 70 } },
    ] },
  });
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const scene = {
    title: 'Teams',
    elements: ids.map(topic),
    snapshots: [
      { id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { arrange: 'grid', ids } } },
      { id: 'p2', title: 'p2', kind: 'key', states: {}, areas: { template: 'nav-main' }, contents: { nav: { arrange: 'column', ids } } },
    ],
    beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }, { id: 'b2', snapshotId: 'p2', speechSegmentId: 's2' }],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle' }],
  };

  it('takes the cell\'s height, its row smaller, and the icon fault when the icon is seen below 64', () => {
    const { project, faults } = assembleFreeScene(scene, [{ id: 's1', text: 'One.' }, { id: 's2', text: 'Two.' }], 'teams');
    const p2 = project?.story.snapshots.find((snapshot) => snapshot.id === 'p2');
    const nav = p2?.areas?.find((area) => area.name === 'nav')?.box as Box;
    const cell = (nav.height - 40 * (ids.length - 1)) / ids.length;
    expect(cell).toBeLessThan(COMPACT_HEIGHT);
    const world = resolveWorldStates(project?.story.elements ?? [], p2?.states ?? {});
    expect(world.a?.height).toBeCloseTo(cell, 6);
    expect(world['a-icon']?.height).toBeCloseTo((78 * cell) / COMPACT_HEIGHT, 6);
    expect((78 * cell) / COMPACT_HEIGHT).toBeLessThan(DESIGN_LIMITS.compactIcon);
    expect(faults.some((fault) => fault.includes('panels drawn small too small for their icons'))).toBe(true);
  });
});
