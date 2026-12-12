import { describe, expect, it } from 'vitest';
import type { VerbStep } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { PlacePicture, PlaceStep } from '../verbs/place-types';
import { boxOf, cards, compile, insideArea, midX, names, noOverlap, type Compiled } from './place-helpers';

/** A titled group with one card per child, `<id>1`, `<id>2`, … */
const group = (id: string, children: number): ScriptElement[] => [
  { id, content: { kind: 'group', titleId: `${id}-title` } },
  { id: `${id}-title`, parentId: id, content: { kind: 'text', text: `Box ${id}`, style: 'title' } },
  ...cards(names(children, id)).map((card): ScriptElement => ({ ...card, parentId: id })),
];
const title: ScriptElement = { id: 'title', content: { kind: 'text', text: 'How the app is built' } };
const ELEMENTS = [title, ...group('a', 2), ...group('b', 3), ...group('c', 2), ...cards(['x'])];
const place = (picture: PlacePicture, lines: number, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, lines: names(lines, 'Line '), ...more });
const fill = (...ids: Array<'a' | 'b' | 'c'>) => Object.fromEntries(ids.map((id) => [id, names({ a: 2, b: 3, c: 2 }[id], id)]));
const shownCards = (story: Compiled, index: number) => story.visible(index).filter((id) => /^[abc]\d$/.test(id));
const childrenIn = (story: Compiled, index: number, id: string) => Object.fromEntries(shownCards(story, index).filter((child) => child.startsWith(id)).map((child) => [child, story.world(index)[child]!]));

describe('place: containers filled one by one', () => {
  const story = compile(ELEMENTS, [place({ body: { layout: 'row', items: ['a', 'b'], inside: fill('a', 'b') } }, 7)]);

  it('gives each box and each child a beat, children right after their box', () => {
    expect(story.snapshots).toHaveLength(7);
    expect(story.snapshots.map((_, index) => shownCards(story, index))).toEqual([[], ['a1'], ['a1', 'a2'], ['a1', 'a2'], ['a1', 'a2', 'b1'], ['a1', 'a2', 'b1', 'b2'], ['a1', 'a2', 'b1', 'b2', 'b3']]);
    expect(story.visible(2)).not.toContain('b');
    expect(story.visible(3)).toContain('b');
    expect(story.visible(0)).toContain('a-title');
  });

  it('has the same boxes in every beat, with the children inside', () => {
    const last = story.world(-1);
    story.snapshots.forEach((_, index) => {
      const world = story.world(index);
      for (const id of story.visible(index)) expect(boxOf(world[id]), `${id} in beat ${index}`).toEqual(boxOf(last[id]));
    });
    insideArea(childrenIn(story, -1, 'a'), last.a!);
    insideArea(childrenIn(story, -1, 'b'), last.b!);
    expect(last.a!.width / last.a1!.width).toBeCloseTo(last.b!.width / last.b1!.width);
  });

  it('lets a waiting child rise into its place', () => {
    expect(story.world(0).a1!.opacity).toBe(0);
    expect(story.world(0).a1!.y).toBeGreaterThan(story.world(1).a1!.y);
  });
});

describe('place: a box that becomes a container', () => {
  const story = compile(ELEMENTS, [
    place({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b'] }, as: { a: 'box', b: 'box' } }, 1, { reveal: 'together' }),
    place({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b'], scale: 1.15 }, as: { a: 'container', b: 'container' } }, 1),
    place({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b'], scale: 1.15, inside: fill('a', 'b') } }, 5),
    place({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b', 'c'], scale: 1.15, inside: fill('c') } }, 3),
  ]);

  it('shows boxes with only their title, then makes room for the children', () => {
    expect(shownCards(story, 0)).toEqual([]);
    const [box, container] = [story.world(0), story.world(1)];
    expect(box.a!.height).toBeCloseTo(128);
    expect(container.a!.height).toBeGreaterThan(box.a!.height * 2);
    expect(container['a-title']!.y - container.a!.y).toBeLessThan(container.a!.height * 0.2);
    expect(shownCards(story, 1)).toEqual([]);
  });

  it('fills them without moving anything', () => {
    for (let index = 2; index <= 6; index += 1) {
      expect(boxOf(story.world(index).a)).toEqual(boxOf(story.world(1).a));
      expect(boxOf(story.world(index).title)).toEqual(boxOf(story.world(0).title));
    }
    expect(shownCards(story, 6)).toHaveLength(5);
  });

  it('shrinks the first two to one scale when a third box joins', () => {
    const [before, last] = [story.world(6), story.world(-1)];
    const scales = ['a', 'b'].map((id) => last[id]!.width / before[id]!.width);
    expect(scales[0]).toBeLessThan(1);
    expect(scales[1]).toBeCloseTo(scales[0]!);
    expect(last.c1!.width).toBeCloseTo(last.a1!.width);
    noOverlap({ a: last.a!, b: last.b!, c: last.c!, title: last.title! });
    expect(shownCards(story, -1)).toHaveLength(7);
  });
});

describe('place: containers in a picture', () => {
  it('gives each its share of the width, and lets unlisted boxes leave with their children', () => {
    const story = compile(ELEMENTS, [
      place({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b'], widths: [30, 70], inside: fill('a', 'b') } }, 7),
      place({ body: { layout: 'row', items: ['b', 'x'] } }, 1),
    ]);
    expect(midX(story.world(6).a)).toBeCloseTo(96 + (1688 * 0.3) / 2);
    expect(midX(story.world(6).b)).toBeCloseTo(96 + 1688 * 0.3 + 40 + (1688 * 0.7) / 2);
    expect(shownCards(story, -1)).toEqual(['b1', 'b2', 'b3']);
    expect(story.visible(-1)).not.toContain('a');
  });

  it('shows everything in one beat with "together"', () => {
    const story = compile(ELEMENTS, [place({ body: { layout: 'row', items: ['a', 'b'], inside: fill('a', 'b') } }, 1, { reveal: 'together' })]);
    expect(story.snapshots).toHaveLength(1);
    expect(shownCards(story, 0)).toHaveLength(5);
  });

  it('fills the main element of a sidebar before the items', () => {
    const story = compile(ELEMENTS, [place({ body: { layout: 'sidebar', main: 'a', items: ['x'], widths: [40, 60], inside: fill('a') } }, 3)]);
    expect(story.snapshots.map((_, index) => story.visible(index).includes('x'))).toEqual([false, false, true]);
    expect(shownCards(story, 0)).toEqual(['a1']);
  });

  it('reveals the rows of a list', () => {
    const list: ScriptElement = { id: 'list', content: { kind: 'list', title: 'Steps', items: ['One', 'Two', 'Three'] } };
    const story = compile([list], [place({ body: { layout: 'center', items: ['list'], inside: { list: ['list-1', 'list-2', 'list-3'] } } }, 4)]);
    expect(story.snapshots.map((_, index) => story.visible(index).filter((id) => /-\d$/.test(id)).length)).toEqual([0, 1, 2, 3]);
    expect(boxOf(story.world(0).list)).toEqual(boxOf(story.world(-1).list));
  });

  it('sizes a box another verb placed by its own room', () => {
    const boxes: VerbStep = { verb: 'boxes', boxes: ['a'], fill: 'a', add: ['a1'], lines: ['One.'] };
    const story = compile(ELEMENTS, [boxes, place({ body: { layout: 'center', items: ['a'] } }, 1)], { show: ['title'], line: 'Start.' });
    const last = story.world(-1);
    expect(shownCards(story, -1)).toEqual(['a1']);
    expect(last.a1!.width).toBeCloseTo(440);
    expect(last.a1!.height).toBeCloseTo(140);
  });
});

describe('place: boxes with fewer lines than items', () => {
  const body = { layout: 'row' as const, items: ['a', 'b', 'x'], inside: fill('a', 'b') };
  const shownIn = (lines: number, more: VerbStep[] = []) => {
    const story = compile(ELEMENTS, [...more, place({ body }, lines)]);
    return story.snapshots.slice(-lines).map((_, index) => story.visible(story.snapshots.length - lines + index).filter((id) => /^([ab]\d?|x)$/.test(id)));
  };

  it('brings in a box with all its items on one line', () => {
    expect(shownIn(3)).toEqual([['a', 'a1', 'a2'], ['a', 'b', 'a1', 'a2', 'b1', 'b2', 'b3'], ['a', 'b', 'x', 'a1', 'a2', 'b1', 'b2', 'b3']].map((ids) => expect.arrayContaining(ids)));
    expect(shownIn(3).map((ids) => ids.length)).toEqual([3, 7, 8]);
  });

  it('brings in a box with its first item when there is one line per item', () => {
    expect(shownIn(6).map((ids) => ids.length)).toEqual([2, 3, 5, 6, 7, 8]);
  });

  it('gives a box that is already there one line for its items', () => {
    const boxes = place({ body: { layout: 'row', items: ['a', 'b', 'x'] }, as: { a: 'box', b: 'box' } }, 3);
    expect(shownIn(2, [boxes]).map((ids) => ids.length)).toEqual([5, 8]);
  });

  it('names each still after its box and gives it time', () => {
    const story = compile(ELEMENTS, [place({ body }, 3)]);
    expect(story.snapshots.map(({ title: name }) => name)).toEqual(['Box a', 'Box b', expect.any(String)]);
    story.snapshots.forEach((_, index) => noOverlap(Object.fromEntries(Object.entries(story.world(index)).filter(([id, box]) => ['a', 'b', 'x'].includes(id) && box.opacity > 0))));
  });
});

describe('place: containers it refuses', () => {
  const filled = place({ body: { layout: 'row', items: ['a', 'b'], inside: { a: ['a1'] } } }, 3);

  it.each<[string, PlacePicture, string]>([
    ['a child of another box', { body: { layout: 'row', items: ['a'], inside: { a: ['b1'] } } }, '"place": "b1" is not a child of "a"'],
    ['a child that already shows', { body: { layout: 'row', items: ['a'], inside: { a: ['a1'] } } }, '"place": "a1" is already on screen; list only the children that appear in this picture in "inside"'],
    ['the title of a box', { body: { layout: 'row', items: ['c'], inside: { c: ['c-title'] } } }, '"place": "c-title" is the title of "c" and shows with it; leave it out of "inside"'],
    ['a box that is not in the body', { body: { layout: 'row', items: ['x'], inside: { a: ['a2'] } } }, '"place": "a" in "inside" is not in the body; list it there too'],
    ['the icon of a card, as a part that comes later', { body: { layout: 'row', items: ['x'], inside: { x: ['x-icon'] } } }, '"place": "x-icon" is the icon of "x" and shows with it; leave it out of "inside"'],
    ['a card as a container', { body: { layout: 'row', items: ['x'] }, as: { x: 'container' } }, '"place": "x" is a card, and only a group can show as a container'],
    ['a box, which hides its children, with items inside', { body: { layout: 'row', items: ['c'], inside: { c: ['c1'] } }, as: { c: 'box' } }, '"place": "c" cannot show items inside as a box; use "container"'],
  ])('%s', (_name, picture, message) => {
    expect(() => compile(ELEMENTS, [filled, place(picture, 1, { reveal: 'together' })])).toThrow(message);
  });

  it('a line count that forgets the children', () => {
    expect(() => compile(ELEMENTS, [place({ body: { layout: 'row', items: ['a', 'x'], inside: fill('a') } }, 1)])).toThrow('"place" brings in 4 new body items (those inside a box count) and has 1 line; give one line per body item (2) or one per body item and child (4)');
  });
});

describe('place: what a box shows as it enters', () => {
  it('has its title at its final size', () => {
    const story = compile(ELEMENTS, [place({ title: { items: ['title'] } }, 1), place({ title: { items: ['title'] }, body: { layout: 'center', items: ['a'] }, as: { a: 'box' } }, 1), place({ body: { layout: 'center', items: ['a'], inside: fill('a') } }, 2)]);
    const [before, box] = story.snapshots;
    expect(box!.states['a1']?.opacity ?? 0).toBe(0);
    expect(boxOf(before!.states['a-title'])).toEqual(boxOf(box!.states['a-title']));
    expect(before!.states['a-title']).toBeDefined();
  });

  it('keeps the items of a box that is already there hidden until their beat', () => {
    const story = compile(ELEMENTS, [
      place({ body: { layout: 'center', items: ['a'] }, as: { a: 'title' } }, 1),
      place({ body: { layout: 'row', items: ['a', 'x'], inside: fill('a') } }, 1, { reveal: 'together' }),
    ]);
    expect(story.snapshots.length).toBeGreaterThan(2);
    expect(story.snapshots.map((_, index) => shownCards(story, index).length)).toEqual([...story.snapshots.slice(1).map(() => 0), 2]);
  });

  it('types the texts inside it in their beat only', () => {
    const notes: ScriptElement[] = [
      { id: 'n', content: { kind: 'group', titleId: 'n-title' } },
      { id: 'n-title', parentId: 'n', content: { kind: 'text', text: 'Notes', style: 'title' } },
      ...['n1', 'n2'].map((id): ScriptElement => ({ id, parentId: 'n', content: { kind: 'text', text: `A note ${id}` } })),
    ];
    const story = compile(notes, [place({ body: { layout: 'center', items: ['n'], inside: { n: ['n1', 'n2'] } } }, 3, { typing: true })]);
    const typed = (id: string) => story.snapshots.map(({ states }) => states[id]?.typing === true);
    expect(typed('n1')).toEqual([false, true, false]);
    expect(typed('n2')).toEqual([false, false, true]);
    expect(typed('n-title')).toEqual([false, false, false]);
  });
});
