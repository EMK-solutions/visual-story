import { describe, expect, it } from 'vitest';
import { addLink, isEngineLink, linkId } from '../verbs/explain';
import { LAYOUT_GEOMETRY } from '../verbs/geometry';
import { cellSizes, LAYOUT_RULES, placeBody } from '../verbs/place-layouts';
import { placeTracks, trackCells, type TrackRules } from '../verbs/place-tracks';
import { SPEC_LAYOUT_NAMES } from '../spec-fields';
import type { PlaceBody, PlacePicture } from '../verbs/place-types';
import type { VerbStep } from '../index';
import { cards, compile, draftOf, names, specsOf } from './place-helpers';

const AREA = { x: 96, y: 291.6, width: 1728, height: 712.8 };

describe('layout registry', () => {
  it('draws every layout in one place: as tracks or the ring, or with a geometry of its own', () => {
    for (const layout of SPEC_LAYOUT_NAMES) expect([layout in LAYOUT_RULES, LAYOUT_GEOMETRY[layout] !== undefined].filter(Boolean), layout).toHaveLength(1);
  });

  it('refuses every body of a layout that is not built yet', () => {
    for (const [layout, { arrivesIn }] of Object.entries(LAYOUT_GEOMETRY).filter(([, geometry]) => geometry.arrivesIn)) {
      const body = { layout, main: 'i1' } as PlaceBody;
      const message = `"place": the layout "${layout}" arrives in ${arrivesIn}`;
      expect(() => placeBody(body, AREA, specsOf(cards(names(3))), 1)).toThrow(message);
      expect(() => cellSizes(body, AREA, 1)).toThrow(message);
      expect(() => compile(cards(names(3)), [{ verb: 'place', picture: { body: { ...body, items: ['i2', 'i3'] } }, lines: ['One.', 'Two.'] }])).toThrow(message);
    }
  });
});

describe('cellSizes', () => {
  const sizes = (body: PlaceBody): number[][] => Object.values(cellSizes(body, AREA, 1)).map(({ width, height }) => [width, height].map((side) => Math.round(side * 100) / 100));
  const same = (count: number, ...size: number[]): number[][] => Array.from({ length: count }, () => size);

  /** Taken before the tracks got a file of their own. */
  it.each<[string, PlaceBody, number[][]]>([
    ['center', { layout: 'center', items: names(1) }, [[1728, 712.8]]],
    ['row', { layout: 'row', items: names(3) }, same(3, 549.33, 712.8)],
    ['row, one bigger', { layout: 'row', items: names(3), bigger: 'i2' }, [[470.86, 712.8], [470.86, 475.2], [470.86, 712.8]]],
    ['column', { layout: 'column', items: names(4) }, same(4, 1728, 160.2)],
    ['column with heights', { layout: 'column', items: names(2), heights: [30, 70] }, [[1728, 201.84], [1728, 470.96]]],
    ['columns', { layout: 'columns', columns: [['i1', 'i2'], ['i3']] }, [[844, 344.4], [844, 344.4], [844, 712.8]]],
    ['columns, one bigger', { layout: 'columns', columns: [['i1', 'i2'], ['i3']], bigger: 'i1' }, [[675.2, 275.52], [675.2, 275.52], [675.2, 712.8]]],
    ['grid', { layout: 'grid', items: names(5) }, same(5, 549.33, 336.4)],
    ['grid, one bigger', { layout: 'grid', items: names(5), bigger: 'i4' }, same(5, 470.86, 269.12)],
    ['sidebar', { layout: 'sidebar', main: 'm', items: names(3) }, [[422, 712.8], ...same(3, 1266, 221.6)]],
    ['ring', { layout: 'ring', main: 'm', items: names(4) }, same(4, 1728, 160.2)],
  ])('%s', (_name, body, expected) => expect(sizes(body)).toEqual(expected));
});

describe('track rules of a new layout', () => {
  const rules: TrackRules = { words: { in: 'a test', advice: 'less' }, isTiled: false, gap: { across: 110, down: 72 } };
  const plan = { columns: [1, 1], rows: [1, 1], slots: names(4).map((id, index) => ({ ids: [id], column: index % 2, row: Math.floor(index / 2) })) };
  const body: PlaceBody = { layout: 'sequence', items: names(4) };
  const context = { specs: specsOf(cards(names(4))), unit: 1, textLimit: Infinity, factor: 1 };

  it('keeps other gaps across than down', () => {
    expect(trackCells(body, plan, AREA, 1, rules).i1).toEqual({ width: 809, height: expect.closeTo(320.4) });
    const boxes = placeTracks(body, plan, AREA, context, rules);
    expect(boxes.i2!.x - boxes.i1!.x).toBeCloseTo(809 + 110);
    expect(boxes.i3!.y - boxes.i1!.y).toBeCloseTo(320.4 + 72);
  });

  it('names the layout when an item could not be read', () => {
    expect(() => placeTracks(body, plan, { ...AREA, width: 400 }, context, rules)).toThrow(/4 items do not fit in a test: .* Use less$/);
  });

  it('keeps a wider gap in a stack', () => {
    const stack = { columns: [1], rows: [1], slots: [{ ids: names(3), column: 0, row: 0 }] };
    const boxes = placeTracks({ ...body, items: names(3) }, stack, AREA, context, { ...rules, isStacked: () => true, stackGap: { min: 72, max: 72 } });
    expect(boxes.i2!.y - boxes.i1!.y - boxes.i1!.height).toBeCloseTo(72);
    expect(boxes.i1!.x).toBeCloseTo(boxes.i3!.x);
  });
});

describe('lines of a picture', () => {
  it('has an id per style, and the old one for an arrow', () => {
    expect([linkId('a', 'b'), linkId('a', 'b', { arrow: 'end' })]).toEqual(['a--b', 'a--b']);
    expect(linkId('a', 'b', { arrow: 'none' })).toBe('a--b--line');
    expect(linkId('a', 'b', { arrow: 'none', route: 'elbow' })).toBe('a--b--elbow--line');
  });

  it('makes two lines of a plain one and an arrow, and knows both again', () => {
    const start = draftOf(cards(['a', 'b']));
    const plain = addLink(start, { from: 'a', to: 'b', arrow: 'none' });
    const both = addLink(addLink(plain, { from: 'a', to: 'b', arrow: 'end' }), { from: 'a', to: 'b', arrow: 'none' });
    const lines = both.elements.filter(({ content }) => content.kind === 'connector');
    expect(lines.map(({ id }) => id)).toEqual(['a--b--line', 'a--b']);
    expect(lines.every(isEngineLink)).toBe(true);
    expect(isEngineLink({ id: 'mine', content: { kind: 'connector', fromId: 'a', toId: 'b' } })).toBe(false);
  });

  it('takes a line of any style away when the next picture does not ask for it', () => {
    const place = (picture: PlacePicture): VerbStep => ({ verb: 'place', picture, reveal: 'together', lines: ['Go.'] });
    const ring: PlacePicture = { body: { layout: 'ring', main: 'a', items: ['b', 'c'] } };
    const styled = (id: string, to: string) => ({ id, content: { kind: 'connector', fromId: 'a', toId: to, arrow: 'none' } }) as const;
    const story = compile([...cards(['a', 'b', 'c']), styled('a--b--line', 'b'), styled('mine', 'c')], [place(ring)]);
    expect(story.visible(0)).toEqual(expect.arrayContaining(['a--b', 'a--c', 'mine']));
    const drawn = (id: string) => story.snapshots[0]!.states[id]?.draw ?? 0;
    expect([drawn('a--b'), drawn('mine'), drawn('a--b--line')]).toEqual([1, 1, 0]);
  });
});
