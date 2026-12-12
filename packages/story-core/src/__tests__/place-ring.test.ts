import { describe, expect, it } from 'vitest';
import { regionAreas } from '../index';
import { MEDIA_LIBRARY_SPEC, MEDIA_QUESTION_SPEC } from '../fixtures/specs';
import { resolveWorldStates } from '../nesting';
import { parseStoryboardSpec } from '../storyboard-spec';
import type { Box } from '../verbs/arrange';
import type { ScriptElement } from '../verbs/cards';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { placeBody } from '../verbs/place-layouts';
import type { PlaceBody, PlaceForm } from '../verbs/place-types';
import { cards, insideArea, midX, midY, names, noOverlap, specsOf } from './place-helpers';

const FRAME = { x: 0, y: 0, width: 1920, height: 1080 };
const iconTop = (ids: readonly string[]): ScriptElement[] => ids.map((id) => ({ id, content: { kind: 'card', variant: 'icon-top', surface: 'none', icon: 'lucide:box', title: id } }));

interface Ring {
  items?: PlaceForm;
  hub?: (ids: readonly string[]) => ScriptElement[];
  hasTitle?: boolean;
  body?: Partial<PlaceBody>;
}

/** A ring of `count` items: its boxes, and the scales of the hub and the items. */
function ring(count: number, { items = 'whole', hub = cards, hasTitle = false, body = {} }: Ring = {}) {
  const ids = names(count);
  const specs = { ...specsOf(cards(ids), items), ...specsOf(hub(['hub'])) };
  const area = regionAreas(FRAME, hasTitle).body;
  const { boxes } = placeBody({ layout: 'ring', main: 'hub', items: ids, size: 'normal', ...body }, area, specs, 1);
  const scaleOf = (id: string) => boxes[id]!.width / specs[id]!.size.width;
  return { area, boxes, specs, hubScale: scaleOf('hub'), itemScale: scaleOf('i1') };
}

/** Free space between two boxes, to the side or above. */
const gap = (a: Box, b: Box): number =>
  Math.max(Math.max(a.x, b.x) - Math.min(a.x + a.width, b.x + b.width), Math.max(a.y, b.y) - Math.min(a.y + a.height, b.y + b.height));

const COUNTS = [2, 3, 4, 5, 6, 7, 8, 9];

describe.each([false, true])('a ring, with a title: %s', (hasTitle) => {
  it.each(COUNTS)('keeps a hub and %i cards apart, inside the area, the hub larger', (count) => {
    const { area, boxes, hubScale, itemScale } = ring(count, { hasTitle });
    insideArea(boxes, area);
    noOverlap(boxes);
    expect(hubScale / itemScale).toBeGreaterThan(1.29);
    if (hubScale / itemScale > 1.31) expect(itemScale).toBeGreaterThanOrEqual(1);
    for (const id of names(count)) expect(gap(boxes[id]!, boxes.hub!)).toBeGreaterThan(63.9);
  });

  it.each(COUNTS)('shows the icon of an icon-top hub no smaller than %i icons around it', (count) => {
    const { area, boxes, specs, hubScale } = ring(count, { items: 'icon', hub: iconTop, hasTitle });
    insideArea(boxes, area);
    noOverlap(boxes);
    expect(specs.hub!.icon! * hubScale).toBeGreaterThanOrEqual(boxes.i1!.width - 0.01);
  });
});

describe('the shape of a ring', () => {
  it.each([3, 4, 6, 8])('spreads %i cards over the width and the height', (count) => {
    const { area, boxes } = ring(count);
    const all = Object.values(boxes);
    const extent = (start: 'x' | 'y', size: 'width' | 'height') => Math.max(...all.map((box) => box[start] + box[size])) - Math.min(...all.map((box) => box[start]));
    expect(extent('x', 'width')).toBeGreaterThan(area.width * 0.75);
    expect(extent('y', 'height')).toBeGreaterThan(area.height * 0.75);
  });

  it('puts four items in the corners when that makes them larger, else the first at the top', () => {
    const corners = ring(4, { items: 'icon', hub: iconTop, hasTitle: true }).boxes;
    expect(midX(corners.i1)).toBeLessThan(midX(corners.hub));
    expect(midY(corners.i1)).toBeCloseTo(midY(corners.i2));
    const { boxes } = ring(5);
    expect(midX(boxes.i1)).toBeCloseTo(midX(boxes.hub));
    expect(midY(boxes.i1)).toBeLessThan(midY(boxes.hub));
  });

  it('draws a large ring larger than a normal one, and a small one smaller, where there is room', () => {
    for (const count of [2, 3, 4, 5, 6]) {
      const [small, normal, large] = (['small', 'normal', 'large'] as const).map((size) => ring(count, { body: { size } }).itemScale);
      expect(large!).toBeGreaterThan(normal! * 1.02);
      expect(small!).toBeLessThan(normal! * 0.95);
    }
  });

  it('makes the hub stand out further only with a size, while the items stay comfortable', () => {
    const { hubScale, itemScale } = ring(3, { hub: iconTop });
    expect(hubScale / itemScale).toBeGreaterThanOrEqual(1.5);
    const plain = ring(3, { hub: iconTop, body: { size: undefined } });
    expect(plain.hubScale / plain.itemScale).toBeCloseTo(1.3);
  });

  it('takes a scale of its own for the hub', () => {
    expect(ring(3, { body: { mainScale: 0.9 } }).hubScale).toBeCloseTo(0.9);
  });
});

describe('in a storyboard spec', () => {
  /** An element's box in one key snapshot, counted from 0. */
  const boxIn = (text: string, index: number, id: string) => {
    const parsed = parseStoryboardSpec(text);
    if (!parsed.ok) throw new Error(parsed.issues.join());
    const result = compileStoryboardSpec(parsed.spec);
    if (!result.ok) throw new Error(result.issues.join());
    const { elements, snapshots } = result.project.story;
    const key = snapshots.filter((snapshot) => snapshot.kind !== 'interim')[index]!;
    return resolveWorldStates(elements, key.states)[id]!;
  };

  it('draws the new hub of example 2 with the largest icon', () => {
    expect(boxIn(MEDIA_QUESTION_SPEC, 2, 'media-library-icon').width).toBeGreaterThanOrEqual(boxIn(MEDIA_QUESTION_SPEC, 2, 'upload-icon').width - 0.01);
  });

  it('keeps the title of example 1 as large as the labels below it', () => {
    expect(boxIn(MEDIA_LIBRARY_SPEC, 1, 'ai-media-library-title').height).toBeGreaterThanOrEqual(boxIn(MEDIA_LIBRARY_SPEC, 1, 'search-title').height - 0.01);
  });
});
