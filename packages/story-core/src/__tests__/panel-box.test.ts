import { describe, expect, it } from 'vitest';
import agenda from '../../../../apps/story/frame-areas/fa-agenda.project.json';
import genetics from '../../../../apps/story/frame-areas/fa-genetics.project.json';
import launchReview from '../../../../apps/story/frame-areas/fa-launch-review.project.json';
import { designFaults } from '../free/design-faults';
import { expandFreeScene } from '../free/helpers';
import { fitted, panelPlan, plannedBox, type PanelSizing } from '../free/panel-size';
import type { PanelType } from '../free/panel-types';
import { resolveWorldStates } from '../nesting';
import type { Element, ElementState, Project } from '../types';
import type { Box } from '../verbs/arrange';

/** TM P8.4, D3: a panel's box in its cell, by its type and `sizing`. */

const units = { width: 600, height: 200 };
const cell = { x: 0, y: 0, width: 1000, height: 400 };
const plan = (type: PanelType, sizing?: PanelSizing, hugged = units) => panelPlan(type, sizing, units, hugged);
const sizeOf = (box: Box) => ({ width: box.width, height: box.height });

describe('plannedBox', () => {
  it('gives a generic panel its cell in a spread row and its own shape packed', () => {
    expect(plannedBox(cell, plan('generic'), 'row', true).box).toEqual(cell);
    expect(plannedBox(cell, plan('generic'), 'row', false, 'start')).toEqual({ box: fitted(cell, units, 'start'), isShape: true });
  });

  it('gives a card its cell in a spread row and in a grid, the width of a spread column', () => {
    expect(plannedBox(cell, plan('card'), 'row', true).box).toEqual(cell);
    const column = plannedBox(cell, plan('card'), 'column', true).box;
    expect(column.width).toBe(1000);
    expect(column.height).toBeCloseTo(333.33, 2);
    expect(plannedBox(cell, plan('card'), 'grid', true).box).toEqual(cell);
  });

  it('gives a bar the whole width in center', () => {
    const { box, isShape } = plannedBox(cell, plan('bar'), 'center', false);
    expect(box.width).toBe(1000);
    expect(box.height).toBeCloseTo(333.33, 2);
    expect(isShape).toBe(false);
  });

  it('keeps the shape of a tile in a spread row', () => {
    expect(plannedBox(cell, plan('tile'), 'row', true)).toEqual({ box: fitted(cell, units, undefined), isShape: true });
  });

  it('takes a written share of the cell, and a written shape over the type', () => {
    expect(plannedBox(cell, plan('generic', { width: 0.5 }), 'row', true).box).toEqual({ x: 250, y: 0, width: 500, height: 400 });
    expect(plannedBox(cell, plan('card', { height: 'shape' }), 'row', true).box.height).toBeCloseTo(333.33, 2);
  });

  it('grows a panel for its words up to its cell', () => {
    const wide = { x: 0, y: 0, width: 2000, height: 400 };
    const grows = (hugged: number) => plan('tile', { width: 'hug' }, { width: hugged, height: 200 });
    expect(plannedBox(wide, grows(900), 'row', false).box).toMatchObject({ x: 100, width: 1800 });
    expect(plannedBox(wide, grows(900), 'row', false, 'start').box).toMatchObject({ x: 0, width: 1800 });
    expect(plannedBox(wide, grows(1200), 'row', false).box.width).toBe(2000);
  });
});

/** Three panels 400 × 420 with an icon and a title, placed by one entry of `main`. */
function picture(type: PanelType, entry: Record<string, unknown>) {
  const panel = (id: string) => ({
    id,
    tone: 'primary',
    content: {
      kind: 'panel',
      type,
      width: 400,
      height: 420,
      paper: 'dark',
      children: [
        { id: `${id}-icon`, content: { kind: 'icon', icon: 'lucide:users', shape: 'circle' }, box: { x: 110, y: 40, width: 180, height: 180 } },
        { id: `${id}-name`, content: { kind: 'text', text: 'Team', style: 'title', align: 'center' }, box: { x: 20, y: 250, width: 360, height: 100 } },
      ],
    },
  });
  const scene = {
    title: 'Teams',
    elements: [panel('a'), panel('b'), panel('c')],
    snapshots: [{ id: 'p1', title: 'Teams', kind: 'key', states: {}, areas: { template: 'main' }, contents: { main: { ids: ['a', 'b', 'c'], ...entry } } }],
    beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }],
    transitions: [],
  };
  const expanded = expandFreeScene(scene);
  expect(expanded.faults).toEqual([]);
  const states = (expanded.scene.snapshots as Array<{ states: Record<string, ElementState> }>)[0]?.states ?? {};
  return resolveWorldStates(expanded.scene.elements as Element[], states);
}

const ROW = { arrange: 'row' };
const TOP = { arrange: 'column', align: 'start' };

describe('panels in areas by their type (estimate)', () => {
  it('lets cards take their cells in a spread row, their icons where a tile has them', () => {
    const cards = picture('card', ROW);
    const tiles = picture('tile', ROW);
    for (const id of ['a', 'b', 'c']) {
      expect(cards[id]?.width).toBeCloseTo(tiles[id]?.width ?? 0, 6);
      expect(cards[id]?.height ?? 0).toBeGreaterThan((tiles[id]?.height ?? 0) + 1);
      for (const key of ['x', 'y', 'width', 'height'] as const) expect(cards[`${id}-icon`]?.[key]).toBeCloseTo(tiles[`${id}-icon`]?.[key] ?? 0, 6);
    }
  });

  it('keeps the shape of tiles in a spread row', () => {
    const tiles = picture('tile', ROW);
    expect((tiles.a?.width ?? 0) / (tiles.a?.height ?? 1)).toBeCloseTo(400 / 420, 9);
  });

  it('packs every type at the top of a column in its own shape, but a bar, which takes the whole width', () => {
    const shaped = picture('tile', TOP);
    for (const type of ['card', 'note', 'badge', 'generic'] as const) {
      const placed = picture(type, TOP);
      for (const id of ['a', 'b', 'c']) expect(placed[id]).toEqual(shaped[id]);
    }
    const bars = picture('bar', TOP);
    const cards = picture('card', ROW);
    const leafWidth = (cards.c?.x ?? 0) + (cards.c?.width ?? 0) - (cards.a?.x ?? 0);
    expect(bars.a?.width).toBeCloseTo(leafWidth, 6);
    expect(bars.a?.height).toBeCloseTo(shaped.a?.height ?? 0, 6);
  });

  it('keeps the shape of a tile in an entry that fills its cells', () => {
    const tiles = picture('tile', { ...ROW, fit: 'fill' });
    expect(sizeOf(tiles.a as Box)).toEqual(sizeOf(picture('tile', ROW).a as Box));
  });
});

/** The world boxes of the panels of a stored project's key picture, at unit 1 (its camera's scale taken out). */
function panelsAt(project: unknown, snapshotId: string, ids: readonly string[]) {
  const { story } = project as Project;
  const snapshot = story.snapshots.find((each) => each.id === snapshotId);
  const unit = (snapshot?.camera?.width ?? 1920) / 1920;
  return ids.map((id) => {
    const state = snapshot?.states[id];
    return { width: (state?.width ?? 0) / unit, height: (state?.height ?? 0) / unit };
  });
}

describe('the stored answers (TM P8.4)', () => {
  it('fills the row of Launch review with its three cards', () => {
    for (const size of panelsAt(launchReview, 'p1', ['audience', 'message', 'ask'])) {
      expect(Math.abs(size.width - 555)).toBeLessThanOrEqual(1);
      expect(Math.abs(size.height - 770)).toBeLessThanOrEqual(1);
    }
  });

  it('gives the bars of the agenda the whole width', () => {
    for (const size of panelsAt(agenda, 'p1', ['results', 'customers', 'plan'])) expect(size.width).toBeCloseTo(1760, 0);
  });

  it('leaves no large empty band below the cards of Genetics', () => {
    const project = genetics as unknown as Project;
    const p1 = project.story.snapshots.find((snapshot) => snapshot.id === 'p1');
    const unit = (p1?.camera?.width ?? 1920) / 1920;
    const bottom = Math.max(...['cells', 'genetics', 'ecology', 'evolution'].map((id) => ((p1?.states[id]?.y ?? 0) + (p1?.states[id]?.height ?? 0) - (p1?.camera?.y ?? 0)) / unit));
    expect(1 - bottom / 1080).toBeLessThan(0.1);
    expect(designFaults(project).filter((fault) => fault.includes('is empty'))).toEqual([]);
  });
});
