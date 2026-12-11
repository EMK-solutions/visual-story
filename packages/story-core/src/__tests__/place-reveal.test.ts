import { describe, expect, it } from 'vitest';
import { keySnapshotGroups, linkId, storylineOutline, type VerbStep } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { PlaceBody, PlacePicture, PlaceStep } from '../verbs/place-types';
import { boxOf, cards, compile, midX, names, type Compiled } from './place-helpers';

const ITEMS = names(4);
const title: ScriptElement = { id: 'title', content: { kind: 'text', text: 'Our platform' } };
const ELEMENTS = [title, ...cards([...ITEMS, 'hub', 'x'])];
const COLUMNS: PlacePicture = { title: { items: ['title'] }, body: { layout: 'columns', columns: [['i1', 'i2'], ['i3', 'i4']] } };
const lines = (count: number): string[] => names(count, 'Line ');
const place = (picture: PlacePicture, count: number, more: Partial<PlaceStep & { interim: boolean }> = {}): VerbStep => ({ verb: 'place', picture, lines: lines(count), ...more });
const opening: VerbStep = place({ body: { layout: 'center', items: ['title'] } }, 1);

/** Once an element shows, its box is the same in every later still from `from` on. */
function expectStill(story: Compiled, from: number): void {
  const seen: Record<string, ReturnType<typeof boxOf>> = {};
  story.snapshots.slice(from).forEach((_, index) => {
    const world = story.world(from + index);
    for (const id of story.visible(from + index)) {
      seen[id] ??= boxOf(world[id]);
      expect(boxOf(world[id]), `${id} in still ${from + index}`).toEqual(seen[id]);
    }
  });
}

describe('place: one by one', () => {
  const story = compile(ELEMENTS, [opening, place(COLUMNS, 4)]);

  it('settles the picture, then brings in one item per beat', () => {
    expect(story.snapshots).toHaveLength(6);
    expect(story.segments.map((segment) => segment.text)).toEqual(['Line 1', '', ...lines(4)]);
    expect(story.snapshots.slice(1).map((_, index) => ITEMS.filter((id) => story.visible(index + 1).includes(id)).length)).toEqual([0, 1, 2, 3, 4]);
    expect(story.transitions.slice(1).map((move) => move.durationSeconds)).toEqual([1, 1, 1, 1]);
  });

  it('makes only the last beat a key snapshot, unless the step says otherwise', () => {
    const kinds = (more: Parameters<typeof place>[2]) => compile(ELEMENTS, [opening, place(COLUMNS, 4, more)]).snapshots.slice(1).map((snapshot) => snapshot.kind ?? 'key');
    expect(kinds({})).toEqual(['interim', 'interim', 'interim', 'interim', 'key']);
    expect(kinds({ keys: 'each' })).toEqual(['interim', 'key', 'key', 'key', 'key']);
    expect(kinds({ interim: true })).toEqual(['interim', 'interim', 'interim', 'interim', 'interim']);
  });

  it('groups its interim stills under one key snapshot', () => {
    const groups = keySnapshotGroups(storylineOutline(story.project).scenes[0]!);
    expect(groups).toHaveLength(2);
    expect(groups[1]!.interim).toHaveLength(4);
  });

  it('titles each snapshot', () => {
    const titled = compile(ELEMENTS, [place(COLUMNS, 4, { titles: ['One', 'Two', 'Three', 'Four'] })]);
    expect(titled.snapshots.map((snapshot) => snapshot.title)).toEqual(['One', 'Two', 'Three', 'Four']);
    expect(story.snapshots.map((snapshot) => snapshot.title)).toEqual(['Our platform', 'Our platform · settle', ...ITEMS]);
  });

  it.each<[string, PlacePicture, number]>([
    ['columns', COLUMNS, 4],
    ['a ring', { body: { layout: 'ring', main: 'hub', items: ITEMS } }, 4],
    ['a grid with cells', { body: { layout: 'grid', items: ITEMS, at: { i1: 'top-left', i2: 'bottom-left', i3: 'top-right', i4: 'bottom-right' } } }, 4],
    ['a sidebar', { body: { layout: 'sidebar', main: 'title', items: ITEMS } }, 4],
  ])('never shifts an item that already shows, in %s', (_name, picture, count) => {
    expectStill(compile(ELEMENTS, [opening, place(picture, count)]), 1);
    expectStill(compile(ELEMENTS, [place(picture, count)]), 0);
  });

  it('moves the kept items to their final places before the new ones come', () => {
    const row = (items: string[]): PlacePicture => ({ body: { layout: 'row', items } });
    const result = compile(ELEMENTS, [place(row(['i1', 'i2']), 1, { reveal: 'together' }), place(row(ITEMS), 2)]);
    expect(result.snapshots).toHaveLength(4);
    expect(midX(result.world(1).i1)).not.toBeCloseTo(midX(result.world(0).i1));
    expectStill(result, 1);

    const kept = compile(ELEMENTS, [place(row(['i1', 'i2']), 1, { reveal: 'together' }), place(row(['i2', 'i1']), 1)]);
    expect(kept.snapshots).toHaveLength(2);
    expect(midX(kept.world(1).i1)).toBeGreaterThan(midX(kept.world(1).i2));
  });

  it('shows the title with the first item when nothing was on screen', () => {
    const result = compile(ELEMENTS, [place(COLUMNS, 4)]);
    expect(result.snapshots).toHaveLength(4);
    expect(result.visible(0)).toEqual(expect.arrayContaining(['title', 'i1']));
    expect(result.visible(0)).not.toContain('i2');
  });

  it('brings the title in before the first item when the view is empty after a travel', () => {
    const result = compile(ELEMENTS, [{ verb: 'travel', to: 'right', line: 'On.' }, place(COLUMNS, 4)], { show: ['x'], line: 'X.' });
    expect(result.snapshots).toHaveLength(6);
    expect(result.transitions[1]!.timing).toMatchObject({ title: { start: 0, end: 0.5 }, i1: { start: 0.35, end: 1 } });
  });

  it('draws each line of a ring with its item', () => {
    const ring: PlaceBody = { layout: 'ring', main: 'hub', items: ITEMS };
    const result = compile(ELEMENTS, [place({ body: ring }, 4)]);
    result.snapshots.forEach((snapshot, index) => {
      expect(ITEMS.map((id) => (snapshot.states[linkId('hub', id)]?.draw ?? 0) > 0)).toEqual(ITEMS.map((_, item) => item <= index));
    });
  });
});

describe('place: together', () => {
  it('staggers the items inside one beat', () => {
    const result = compile(ELEMENTS, [opening, place(COLUMNS, 1, { reveal: 'together' })]);
    expect(result.snapshots).toHaveLength(3);
    const windows = ITEMS.map((id) => result.transitions[1]!.timing![id]!);
    windows.forEach((window, index) => {
      expect(window.start).toBeGreaterThanOrEqual(index === 0 ? 0 : windows[index - 1]!.start + 0.01);
      expect(window.end).toBeLessThanOrEqual(1);
    });
  });
});

describe('place: typing', () => {
  const texts: ScriptElement[] = ['one', 'two'].map((id) => ({ id, content: { kind: 'text', text: `Text ${id}` } }));
  const typed = (story: Compiled, id: string) => story.snapshots.map((snapshot) => snapshot.states[id]?.typing === true);

  it('types a new body text in its own beat, and never the title', () => {
    const result = compile([title, ...texts], [place({ title: { items: ['title'] }, body: { layout: 'column', items: ['one', 'two'] } }, 2, { typing: true })]);
    expect(typed(result, 'one')).toEqual([true, false]);
    expect(typed(result, 'two')).toEqual([false, true]);
    expect(typed(result, 'title')).toEqual([false, false]);
  });

  it('types a centred text once', () => {
    const result = compile([title, ...texts], [place({ body: { layout: 'center', items: ['one'] } }, 1, { typing: true }), place({ title: { items: ['one'] }, body: { layout: 'center', items: ['two'] } }, 1)]);
    expect(typed(result, 'one')).toEqual([true, false, false]);
  });
});
