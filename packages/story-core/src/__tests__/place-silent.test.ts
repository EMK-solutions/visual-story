import { describe, expect, it, vi } from 'vitest';
import type { VerbStep } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { LayoutGeometry, PlaceLink } from '../verbs/geometry/types';
import type { PlaceBody, PlacePicture, PlaceStep } from '../verbs/place-types';
import { boxOf, cards, compile, names, specsOf, type Compiled } from './place-helpers';

/**
 * Layouts that stand in for those of later steps, so the pictures around them can be
 * tested: `compare` has headers over its columns and a divider, `sides` joins its
 * middle with the next item, `sequence` has plain lines from each item to the next.
 */
vi.mock('../verbs/geometry', async () => {
  const { bodyIds, placeTracks, trackCells } = await import('../verbs/place-tracks');
  const rules = { words: { in: 'a test', advice: 'less' }, isTiled: false, isStacked: () => true };
  const columnsOf = (body: PlaceBody) => {
    const columns = body.layout === 'sides' ? bodyIds(body).items.map((id) => [id]) : (body.columns ?? (body.items ?? []).map((id) => [id]));
    return { columns: columns.map(() => 1), rows: [1], slots: columns.map((ids, column) => ({ ids, column, row: 0 })) };
  };
  const geometry = (extra: Partial<LayoutGeometry> = {}): LayoutGeometry => ({
    reads: ['items', 'columns', 'headers', 'divider', 'main'],
    needsMain: false,
    words: rules.words,
    cells: (body, area, unit) => trackCells(body, columnsOf(body), area, unit, rules),
    place: (body, area, context) => {
      const below = { ...area, y: area.y + 120 * context.unit, height: area.height - 120 * context.unit };
      const width = area.width / Math.max(1, body.headers?.length ?? 1);
      const headers = (body.headers ?? []).map((id, index) => [id, { x: area.x + index * width, y: area.y, width: width * 0.8, height: 80, opacity: 1 }]);
      const divider = body.divider ? [[body.divider, { x: area.x + area.width / 2 - 2, y: area.y, width: 4, height: area.height, opacity: 1 }]] : [];
      const { items } = bodyIds(body);
      const links: PlaceLink[] = body.layout === 'sequence' ? items.slice(1).map((to, index) => ({ from: items[index] as string, to, arrow: 'none' })) : [];
      return { boxes: { ...placeTracks(body, columnsOf(body), below, context, rules), ...Object.fromEntries([...headers, ...divider]) }, links };
    },
    ...extra,
  });
  return { LAYOUT_GEOMETRY: { compare: geometry(), sequence: geometry(), sides: geometry({ joinsNext: (body) => (body.main ? [body.main] : []) }) } };
});

const place = (picture: PlacePicture, lines: number, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, lines: names(lines, 'Line '), ...more });
const row = (...items: string[]): PlacePicture => ({ body: { layout: 'row', items } });
const opacity = (story: Compiled, index: number, ...ids: string[]) => ids.map((id) => Math.round((story.world(index)[id]?.opacity ?? 0) * 100) / 100);

describe('dimmed elements', () => {
  const full = { body: { layout: 'ring', main: 'hub', items: ['a', 'b', 'c'] } } satisfies PlacePicture;
  const story = compile(cards(['hub', 'a', 'b', 'c', 'x']), [place(full, 1, { reveal: 'together' }), place({ ...full, dimmed: ['b', 'c'] }, 1), place(full, 1)]);

  it('dims and brightens in place, with parts and lines', () => {
    expect(story.snapshots).toHaveLength(3);
    for (const index of [0, 2]) expect(opacity(story, index, 'hub', 'a', 'b', 'b-title', 'hub--b')).toEqual([1, 1, 1, 1, 1]);
    expect(opacity(story, 1, 'hub', 'a', 'hub--a', 'b', 'b-title', 'b-icon')).toEqual([1, 1, 1, 0.55, 0.55, 0.55]);
    expect(story.snapshots[1]!.states['hub--b']!.opacity).toBe(0.55);
    for (const id of ['hub', 'a', 'b', 'c']) expect(boxOf(story.world(1)[id])).toEqual(boxOf(story.world(0)[id]));
  });

  it('refuses an element the picture does not list', () => {
    expect(() => compile(cards(['a', 'b']), [place({ ...row('a'), dimmed: ['b'] }, 1)])).toThrow('"place": "b" in "dimmed" is not in the picture; list it in the title or the body, or dim what is not listed with "others": "dim"');
  });

  it('leaves what stays at full opacity', () => {
    const title: PlacePicture = { title: { items: ['t'] }, body: { layout: 'row', items: ['a', 'b'] } };
    const stays = compile(cards(['t', 'a', 'b']), [place(title, 1, { reveal: 'together' }), place({ body: title.body!, dimmed: ['a'] }, 1, { stay: ['t'] })]);
    expect(opacity(stays, -1, 't', 'a', 'b')).toEqual([1, 0.55, 1]);
  });
});

describe('a part a card gets later', () => {
  /** Cards with an icon over a label, and a text below it. */
  const noted = (ids: string[]): ScriptElement[] => ids.map((id) => ({ id, content: { kind: 'card', icon: 'lucide:box', title: id, body: `About ${id}`, variant: 'icon-top' } }));
  const plain = (ids: string[]): ScriptElement[] => ids.map((id) => ({ id, content: { kind: 'card', icon: 'lucide:box', title: id, variant: 'icon-top' } }));
  const picture = row('a', 'b');
  const filled: PlacePicture = { body: { ...picture.body!, inside: { a: ['a-body'], b: ['b-body'] } } };

  it('waits without taking room', () => {
    const later = compile(noted(['a', 'b']), [place(picture, 2), place(filled, 2)]);
    const never = compile(plain(['a', 'b']), [place(picture, 2)]);
    for (const index of [0, 1]) for (const id of later.visible(index)) expect(boxOf(later.world(index)[id]), id).toEqual(boxOf(never.world(index)[id]));
    expect(later.visible(1)).not.toContain('a-body');
  });

  it('comes in a beat of its own, or all in one', () => {
    const story = compile(noted(['a', 'b']), [place(picture, 2), place(filled, 2)]);
    const shown = story.snapshots.slice(2).map((_, index) => story.visible(index + 2).filter((id) => /body/.test(id)));
    expect(shown).toEqual([[], ['a-body'], ['a-body', 'b-body']]);
    // The card has its new height before the first part comes, and keeps it.
    expect(boxOf(story.world(2).a)).toEqual(boxOf(story.world(4).a));
    expect(story.world(2).a!.height / story.world(2).a!.width).toBeGreaterThan(story.world(1).a!.height / story.world(1).a!.width);
    const together = compile(noted(['a', 'b']), [place(picture, 2), place(filled, 1, { reveal: 'together' })]);
    expect(together.visible(-1)).toEqual(expect.arrayContaining(['a-body', 'b-body']));
    expect(() => compile(noted(['a', 'b']), [place(picture, 2), place(filled, 1)])).toThrow(/brings in 2 new body items/);
  });

  it('comes with the settle still and takes no line when it is quiet', () => {
    const quiet: PlacePicture = { body: { layout: 'row', items: ['a', 'b', 'c'], inside: { a: ['a-body'] } }, quiet: ['a-body'] };
    const settled = compile(noted(['a', 'b', 'c']), [place(picture, 2), place(quiet, 1)]);
    expect(settled.snapshots).toHaveLength(4);
    expect(settled.snapshots.slice(2).map((_, index) => settled.visible(index + 2).includes('a-body'))).toEqual([true, true]);
    const alone = compile(noted(['a', 'b']), [place(picture, 2), place({ body: { ...picture.body!, inside: { a: ['a-body'] } }, quiet: ['a-body'] }, 1)]);
    expect(alone.snapshots).toHaveLength(3);
    expect(alone.visible(-1)).toContain('a-body');
    expect(() => compile(noted(['a', 'b']), [place({ ...picture, quiet: ['a-body'] }, 2)])).toThrow('"place": "a-body" in "quiet" is not in "inside"');
  });

  it('stays in later pictures and after a way back', () => {
    const story = compile(noted(['a', 'b']), [place(picture, 2), place(filled, 1, { reveal: 'together' }), { verb: 'zoom', into: 'a', line: 'Closer.' }, { verb: 'back', line: 'And back.' }, place(row('b', 'a'), 1)]);
    expect(story.visible(-1)).toEqual(expect.arrayContaining(['a-body', 'b-body']));
    const beat = story.project.story.scenes[story.project.story.sceneIds[0]!]!.beats.at(-2)!;
    const back = story.snapshots.findIndex(({ id }) => id === beat.snapshotId);
    expect(story.visible(back)).toEqual(expect.arrayContaining(['a-body', 'b-body']));
  });
});

describe('headers and a divider', () => {
  const text = (id: string): ScriptElement => ({ id, content: { kind: 'text', text: id } });
  const ELEMENTS: ScriptElement[] = [text('now'), text('next'), { id: 'line', content: { kind: 'shape', shape: 'line' } }, ...cards(['a', 'b', 'c', 'd', 'x'])];
  const compare = (left: string[], right: string[]): PlacePicture => ({ body: { layout: 'compare', columns: [left, right], headers: ['now', 'next'], divider: 'line' } });
  const silent = (story: Compiled, index: number) => story.visible(index).filter((id) => ['now', 'next', 'line'].includes(id)).sort();

  it('comes with the first item of its column, the divider with the first beat', () => {
    const story = compile(ELEMENTS, [place(compare(['a', 'b'], ['c']), 3)]);
    expect(story.snapshots.map((_, index) => silent(story, index))).toEqual([['line', 'now'], ['line', 'now'], ['line', 'next', 'now']]);
    // Before its item, in the same move.
    const { timing } = story.transitions[1]!;
    expect(timing!.next!.end).toBeLessThan(timing!.c!.end);
  });

  it('waits behind a settle still for its item', () => {
    const story = compile(ELEMENTS, [place(row('x'), 1), place(compare(['a'], ['b']), 2)]);
    expect(story.snapshots.map((_, index) => silent(story, index))).toEqual([[], [], ['line', 'now'], ['line', 'next', 'now']]);
  });

  it('comes in the settle still when nothing in its column is new', () => {
    const story = compile(ELEMENTS, [place(row('a', 'c'), 2), place(compare(['a'], ['c', 'd']), 1)]);
    expect(story.snapshots).toHaveLength(4);
    expect(silent(story, 2)).toEqual(['now']);
    expect(silent(story, 3)).toEqual(['line', 'next', 'now']);
  });

  it('comes with the one beat when nothing at all is new, and then stays', () => {
    const story = compile(ELEMENTS, [place(row('a', 'c'), 2), place(compare(['a'], ['c']), 1), place(compare(['a'], ['c', 'd']), 1)]);
    expect(silent(story, 2)).toEqual(['line', 'next', 'now']);
    for (const index of [3, 4]) expect(silent(story, index)).toEqual(['line', 'next', 'now']);
    expect(story.snapshots).toHaveLength(5);
  });

  it('comes with everything else when it is told together, also in a hurry', () => {
    const story = compile(ELEMENTS, [place(row('x'), 1), place(compare(['a'], ['b']), 1, { reveal: 'together', pace: 'quick' })]);
    expect(silent(story, -1)).toEqual(['line', 'next', 'now']);
  });

  it('leaves with the picture', () => {
    const story = compile(ELEMENTS, [place(compare(['a'], ['b']), 2), place(row('a', 'b'), 1)]);
    expect(silent(story, -1)).toEqual([]);
  });
});

describe('an item that may come with the next one', () => {
  const sides: PlacePicture = { body: { layout: 'sides', main: 'app', columns: [['in'], ['out', 'more']] } };
  const beats = (lines: number) => {
    const story = compile(cards(['in', 'app', 'out', 'more']), [place(sides, lines)]);
    return story.snapshots.map((_, index) => story.visible(index).filter((id) => ['in', 'app', 'out', 'more'].includes(id)).length);
  };

  it('has a line of its own, or one fewer is enough', () => {
    expect(beats(4)).toEqual([1, 2, 3, 4]);
    expect(beats(3)).toEqual([1, 3, 4]);
    expect(() => beats(2)).toThrow(/brings in 4 new body items and has 2 lines/);
  });
});

describe('lines of another style', () => {
  it('lets the plain line leave as the arrow between the same two comes', () => {
    const plain: PlacePicture = { body: { layout: 'sequence', items: ['a', 'b'] } };
    const arrow: PlacePicture = { body: { layout: 'ring', main: 'a', items: ['b', 'c'] } };
    const story = compile(cards(['a', 'b', 'c']), [place(plain, 2), place(arrow, 1)]);
    const drawn = (index: number) => ['a--b--line', 'a--b'].map((id) => story.snapshots.at(index)!.states[id]?.draw ?? 0);
    expect([drawn(0), drawn(1), drawn(-1)]).toEqual([[0, 0], [1, 0], [0, 1]]);
  });
});

describe('type that follows its box', () => {
  it('lets a stat and a chip shrink as far as they can be read, and the fixed ones not at all', () => {
    const specs = specsOf([
      { id: 'sum', content: { kind: 'stat', value: 12, label: 'Orders' } },
      { id: 'sized', content: { kind: 'stat', value: 12, label: 'Orders', sizedBy: 'box' } },
      { id: 'chip', content: { kind: 'chip', text: 'Done' } },
      { id: 'sizedChip', content: { kind: 'chip', text: 'Done', sizedBy: 'box' } },
    ]);
    expect([specs.sum!.min, specs.chip!.min]).toEqual([1, 1]);
    // A chip is 56 high, its type half of that, and the smallest type is 20.
    expect(specs.sizedChip!.min).toBeCloseTo(20 / 28);
    expect(specs.sized!.size.height).toBeGreaterThan(0);
  });
});
