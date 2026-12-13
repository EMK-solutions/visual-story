import { describe, expect, it } from 'vitest';
import { agentScriptSchema, linkId, ScriptError, type VerbStep } from '../index';
import type { ScriptElement } from '../verbs/cards';
import type { PlaceBody, PlacePicture, PlaceStep } from '../verbs/place-types';
import { boxOf, cards, compile, midX, midY, names, noOverlap } from './place-helpers';

const text = (id: string, words = id): ScriptElement => ({ id, content: { kind: 'text', text: words } });
const together = (picture: PlacePicture, more: Partial<PlaceStep> = {}): VerbStep => ({ verb: 'place', picture, reveal: 'together', lines: ['Here it is.'], ...more });
const row = (...items: string[]): PlacePicture => ({ body: { layout: 'row', items } });
const ABCD = cards(['a', 'b', 'c', 'd']);

describe('place: the diff', () => {
  const story = compile(ABCD, [together(row('a', 'b')), together(row('b', 'c'))]);
  const [, settle, last] = story.snapshots;

  it('moves the kept, brings in the new and sends the others away', () => {
    expect(story.snapshots).toHaveLength(3);
    expect(story.world(0).b!.x).toBeGreaterThan(story.world(2).b!.x);
    expect(last!.states.c).toMatchObject({ opacity: 1 });
    expect(settle!.states.a).toMatchObject({ opacity: 0 });
    expect(last!.states.a).toBeUndefined();
    expect(story.visible(-1).filter((id) => id.length === 1)).toEqual(['b', 'c']);
  });

  it('parks a new element, hidden, on the still before it', () => {
    expect(settle!.states.c).toMatchObject({ opacity: 0, x: last!.states.c!.x });
    expect(settle!.states.c!.y).toBeGreaterThan(last!.states.c!.y);
  });

  it('rearranges first, in a silent interim still', () => {
    expect(settle!.kind).toBe('interim');
    expect(story.segments[1]).toMatchObject({ text: '', durationSeconds: 0.4 });
    expect(boxOf(settle!.states.b)).toEqual(boxOf(last!.states.b));
    expect(story.transitions[0]).toMatchObject({ durationSeconds: 1.2, timing: { a: { start: 0, end: 0.4 }, b: { start: 0.2, end: 1 } } });
    expect(story.transitions[1]!.durationSeconds).toBe(1.8);
  });

  it('settles faster when nothing moves', () => {
    const faster = compile(ABCD, [together({ body: { layout: 'grid', items: ['a', 'b'], at: { a: 'top-left', b: 'top-right' } } }), together({ body: { layout: 'grid', items: ['a', 'c'], at: { a: 'top-left', c: 'top-right' } } })]);
    expect(faster.transitions[0]!.durationSeconds).toBe(0.6);
  });

  it('leaves nothing of four icons behind a title and a row', () => {
    const icons = names(4, 'icon').map((id): ScriptElement => ({ id, content: { kind: 'icon', icon: 'lucide:box' } }));
    const corners: PlaceBody = { layout: 'grid', items: names(4, 'icon'), at: { icon1: 'top-left', icon2: 'top-right', icon3: 'bottom-left', icon4: 'bottom-right' } };
    const result = compile([...icons, text('title'), ...ABCD], [together({ body: corners }), together({ title: { items: ['title'] }, body: { layout: 'row', items: ['a', 'b', 'c'] } })]);
    expect(result.visible(-1).filter((id) => id.startsWith('icon'))).toEqual([]);
    expect(result.visible(-1)).toEqual(expect.arrayContaining(['title', 'a', 'b', 'c']));
  });

  it('needs no settle still in an opening, or when nothing changes before the new item', () => {
    expect(compile(ABCD, [together(row('a', 'b', 'c'))]).snapshots).toHaveLength(1);
    const added = compile([...ABCD, text('title')], [together({ title: { items: ['title'] } }), together({ title: { items: ['title'] }, body: { layout: 'row', items: ['a'] } })]);
    expect(added.snapshots.map((snapshot) => snapshot.kind)).toEqual([undefined, undefined]);
  });

  it('only rearranges, in one beat, when nothing is new', () => {
    const result = compile(ABCD, [together(row('a', 'b', 'c')), { verb: 'place', picture: { title: { items: ['a'] }, body: { layout: 'row', items: ['b'] } }, lines: ['Look again.'] }]);
    expect(result.snapshots).toHaveLength(2);
    expect(result.transitions[0]).toMatchObject({ durationSeconds: 1.6, timing: { c: { start: 0, end: 0.4 }, a: { start: 0.15, end: 0.85 } } });
  });

  it('lets an element that has left come back in its new cell', () => {
    const result = compile(ABCD, [together(row('a', 'b')), together(row('b', 'c')), together(row('c', 'a'))]);
    const back = result.world(-1).a!;
    const parked = result.world(-2).a!;
    expect(parked.opacity).toBe(0);
    expect(parked.x).toBeCloseTo(back.x);
    expect(back.x).toBeGreaterThan(result.world(0).a!.x);
  });

  it('sends the others off the way the step says', () => {
    const result = compile(ABCD, [together(row('a', 'b')), together(row('b', 'c'), { exitTo: 'left', enterFrom: 'right' })]);
    expect(result.world(1).a!.x + result.world(1).a!.width).toBeLessThan(0);
    expect(result.world(1).c!.x).toBeGreaterThan(1920);
    expect(result.visible(-1)).not.toContain('a');
  });
});

describe('place: lines that come alone', () => {
  const ITEMS = ['b', 'c', 'd'];
  const ring = (connect: boolean, items = ITEMS): PlacePicture => ({ body: { layout: 'ring', main: 'a', items, connect } });
  const linesOnly = (items: string[], before: PlacePicture): VerbStep[] => [together(before), { verb: 'place', picture: ring(true, items), lines: [], rest: 0.1 }];
  const ids = (items: string[]): string[] => items.map((id) => linkId('a', id));

  it('draws them one after another, in the order of the items', () => {
    const result = compile(ABCD, linesOnly(['c', 'd', 'b'], ring(false, ['c', 'd', 'b'])));
    const windows = ids(['c', 'd', 'b']).map((id) => result.transitions.at(-1)!.timing![id]!);
    expect(windows[0]!.start).toBe(0);
    expect(windows[2]!.end).toBe(1);
    expect(windows[1]!.start).toBeGreaterThan(windows[0]!.start);
    expect(windows[2]!.start).toBeGreaterThan(windows[1]!.start);
    for (const id of ids(ITEMS)) expect(result.snapshots.at(-1)!.states[id]).toMatchObject({ draw: 1 });
    for (const id of ITEMS) expect(boxOf(result.world(-1)[id])).toEqual(boxOf(result.world(0)[id]));
  });

  it('draws a single new line at the end of the move', () => {
    const pair = (connect: boolean): PlacePicture => ({ body: { layout: 'sequence', items: ['a', 'b'], connect } });
    const single = compile(ABCD, [together(pair(false)), { verb: 'place', picture: pair(true), lines: [], rest: 0.1 }]);
    expect(single.transitions.at(-1)!.timing).toEqual({ [linkId('a', 'b')]: { start: 0.6, end: 1 } });
  });

  it('draws lines together when an item comes or moves in the same step', () => {
    const entering = compile(ABCD, [together(ring(false, ['b', 'c'])), together(ring(true))]);
    const moving = compile(ABCD, linesOnly(ITEMS, ring(false, ['d', 'c', 'b'])));
    for (const { transitions } of [entering, moving]) {
      const windows = transitions.flatMap(({ timing = {} }) => ids(ITEMS).flatMap((id) => timing[id] ?? []));
      expect(windows).toEqual(Array(3).fill({ start: 0.6, end: 1 }));
    }
  });
});

describe('place: the title', () => {
  const elements = [text('hero', 'AI Media Library'), ...ABCD];

  it('shrinks an opening element to the band, then keeps its box', () => {
    const result = compile(elements, [
      together({ body: { layout: 'center', items: ['hero'], scale: 3 } }),
      together({ title: { items: ['hero'] }, body: { layout: 'row', items: ['a', 'b'] } }),
      together({ title: { items: ['hero'] }, body: { layout: 'column', items: ['c', 'd'] } }),
    ]);
    const [opening, first, last] = [result.world(0).hero!, result.world(2).hero!, result.world(-1).hero!];
    expect(opening.height).toBeCloseTo(330);
    expect(first.height).toBeCloseTo(172.8);
    expect(first.width / first.height).toBeCloseTo(opening.width / opening.height);
    expect(boxOf(last)).toEqual(boxOf(first));
  });

  it('enters at its natural size, or the scale of the step', () => {
    const height = (scale?: number) => compile(elements, [together({ title: { items: ['hero'], ...(scale ? { scale } : {}) } })]).world(0).hero!.height;
    expect([height(), height(1.2)]).toEqual([110, expect.closeTo(132)]);
  });
});

describe('place: keep and dim', () => {
  const logo: ScriptElement = { id: 'logo', content: { kind: 'icon', icon: 'lucide:box' } };
  const corner = together({ body: { layout: 'grid', items: ['logo'], at: { logo: 'top-left' } } });

  it('keeps a logo in its corner and lays the picture out beside it', () => {
    const result = compile([logo, ...ABCD], [corner, together({ body: { layout: 'column', items: ['a', 'b'] } }, { others: 'keep' })]);
    const last = result.world(-1);
    expect(boxOf(last.logo)).toEqual(boxOf(result.world(0).logo));
    expect(last.logo!.opacity).toBe(1);
    noOverlap({ logo: last.logo!, a: last.a!, b: last.b! });
  });

  it('dims the others and their line, and brings them back', () => {
    const line: ScriptElement = { id: 'line', content: { kind: 'connector', fromId: 'logo', toId: 'd' } };
    const dimmed = together({ body: { layout: 'center', items: ['a'] } }, { others: 'dim' });
    const start = { show: ['logo', 'd'], arrange: 'column' as const, area: 'left' as const, line: 'Start.' };
    const result = compile([logo, ...ABCD, line], [dimmed], start);
    expect(result.snapshots.at(-1)!.states).toMatchObject({ logo: { opacity: 0.4 }, d: { opacity: 0.55 }, line: { opacity: 0.4, draw: 1 }, a: { opacity: 1 } });

    const listed = compile([logo, ...ABCD, line], [dimmed, together(row('logo', 'd'))], start);
    expect(listed.snapshots.at(-1)!.states).toMatchObject({ logo: { opacity: 1 }, d: { opacity: 1 }, line: { opacity: 1 } });

    const kept = compile([logo, ...ABCD, line], [dimmed, together({ body: { layout: 'center', items: ['a'] } }, { others: 'keep' })], start);
    expect(kept.snapshots.at(-1)!.states).toMatchObject({ logo: { opacity: 1 }, d: { opacity: 1 } });
  });

  it('keeps the lines of a ring that stays', () => {
    const elements = [logo, ...cards(['a', 'b', 'c'])];
    const ring: PlacePicture = { title: { items: ['logo'] }, body: { layout: 'ring', main: 'a', items: ['b', 'c'] } };
    expect(compile(elements, [together(ring), together({ title: { items: ['logo'] } }, { others: 'dim' })]).snapshots.at(-1)!.states[linkId('a', 'b')]).toMatchObject({ draw: 1, opacity: 0.55 });
  });

  it('refuses a picture with no room beside what stays', () => {
    const big: ScriptElement = { id: 'big', content: { kind: 'detail', icon: 'lucide:box', title: 'Big', body: 'Text' } };
    expect(() => compile([logo, big], [together({ body: { layout: 'center', items: ['big'], scale: 3 } }), together(row('logo'), { others: 'keep' })])).toThrow('"place": no room beside "Big"; list it in the picture, or let the others leave');
  });
});

describe('place: lines', () => {
  const ring: PlaceBody = { layout: 'ring', main: 'a', items: ['b', 'c', 'd'] };

  it('draws one line per ring item and retracts them when the next picture has none', () => {
    const result = compile(ABCD, [together({ body: ring }), together({ title: { items: ['a'] }, body: { layout: 'row', items: ['b', 'c', 'd'] } })]);
    const links = ['b', 'c', 'd'].map((id) => linkId('a', id));
    expect(links.map((id) => result.snapshots[0]!.states[id]?.draw)).toEqual([1, 1, 1]);
    expect(links.map((id) => result.snapshots[1]!.states[id]?.draw)).toEqual([0, 0, 0]);
    expect(result.transitions[0]!.timing![links[0]!]).toEqual({ start: 0, end: 0.35 });
  });

  it('draws them again for a connected sidebar', () => {
    const result = compile(ABCD, [together({ body: ring }), together(row('a', 'b')), together({ body: { layout: 'sidebar', main: 'a', items: ['b', 'c'], connect: true } })]);
    expect(result.snapshots.at(-1)!.states[linkId('a', 'c')]?.draw).toBe(1);
    expect(result.snapshots.at(-1)!.states[linkId('a', 'd')]?.draw ?? 0).toBe(0);
  });

  it('pops ring items out of the hub', () => {
    const result = compile(ABCD, [together({ title: { items: ['a'] } }), together({ body: ring })]);
    const hub = result.world(-1).a!;
    expect([midX(result.world(-2).b), midY(result.world(-2).b)]).toEqual([expect.closeTo(midX(hub)), expect.closeTo(midY(hub))]);
  });

  it('still draws a connector the script declares', () => {
    const line: ScriptElement = { id: 'own', content: { kind: 'connector', fromId: 'a', toId: 'b' } };
    expect(compile([...ABCD, line], [together(row('a', 'b'))]).snapshots[0]!.states.own?.draw).toBe(1);
  });
});

describe('place: nested elements, opening and camera', () => {
  it('lifts a listed child out of its box while the box leaves', () => {
    const box: ScriptElement = { id: 'box', content: { kind: 'group', layout: 'row' } };
    const inside = cards(['a', 'b']).map((card): ScriptElement => ({ ...card, parentId: 'box' }));
    const result = compile([box, ...inside, ...cards(['c'])], [together({ body: { layout: 'center', items: ['box'] } }), together({ title: { items: ['a'] }, body: { layout: 'row', items: ['c'] } })]);
    expect(result.snapshots[1]!.states.a).toMatchObject({ detached: true, opacity: 1 });
    expect(result.visible(-1)).toEqual(expect.arrayContaining(['a', 'a-icon', 'c']));
    expect(result.visible(-1)).not.toContain('box');
    expect(result.visible(-1)).not.toContain('b');
  });

  it('opens a story without "start", and asks for one of the two', () => {
    expect(compile(ABCD, [together(row('a'))]).segments[0]!.text).toBe('Here it is.');
    const grow: VerbStep = { verb: 'grow', group: ['a'], lines: ['A.'] };
    expect(() => compile(ABCD, [grow])).toThrow(ScriptError);
    expect(() => compile(ABCD, [grow])).toThrow('start: the story opens with "start", or with a "place" step first');
  });

  it('places the picture in the view after a travel', () => {
    const travel: VerbStep = { verb: 'travel', to: 'right', enter: ['b'], line: 'Next.' };
    const result = compile(ABCD, [travel, together(row('b', 'c'))], { show: ['a'], line: 'A.' });
    const camera = result.snapshots[1]!.camera!;
    expect(camera.x).toBeGreaterThan(1920);
    expect(result.snapshots.at(-1)!.camera).toEqual(camera);
    expect((midX(result.world(-1).b) + midX(result.world(-1).c)) / 2).toBeCloseTo(camera.x + 960);
    expect(result.snapshots.at(-1)!.states.a).toEqual(result.snapshots[1]!.states.a);
    expect(result.world(-1).a!.opacity).toBe(1);
  });

  it('scales the picture with the view after a zoom', () => {
    const result = compile([...ABCD, text('title')], [{ verb: 'zoom', into: 'a', line: 'Closer.' }, together({ title: { items: ['a'] }, body: { layout: 'row', items: ['c', 'd'] } })], { show: ['a', 'b'], line: 'A.' });
    const camera = result.snapshots[1]!.camera!;
    expect(camera.width).toBeLessThan(1920);
    expect(result.snapshots.at(-1)!.camera).toEqual(camera);
    const c = result.world(-1).c!;
    expect(c.width).toBeCloseTo((440 * camera.width) / 1920);
    expect(c.y).toBeGreaterThan(camera.y + camera.height * 0.27);
  });
});

describe('place: errors', () => {
  const refused = (step: VerbStep, elements: readonly ScriptElement[] = ABCD) => () => compile(elements, [together(row('a')), step]);
  const line: ScriptElement = { id: 'line', content: { kind: 'connector', fromId: 'a', toId: 'b' } };

  it.each<[string, VerbStep, RegExp]>([
    ['a wrong line count', together(row('b', 'c'), { lines: ['One.', 'Two.'] }), /brings in 2 new body items and has 2 lines; with "together" it is one beat/],
    ['two lines for nothing new', { verb: 'place', picture: row('a'), lines: ['One.', 'Two.'] }, /brings in 0 new body items and has 2 lines; give one line/],
    ['an unknown id', together(row('a', 'nobody')), /Unknown element "nobody"/],
    ['an id listed twice', together({ title: { items: ['a'] }, body: { layout: 'row', items: ['a', 'b'] } }), /"place" names "a" twice/],
    ['a listed line', together(row('a', 'line')), /"line" is a line/],
    ['an empty picture', together({}), /needs a "title" or a "body"/],
    ['an origin that is not on screen', together(row('a', 'b'), { enterFrom: 'd' }), /origin "d" is not on screen/],
  ])('names the step for %s', (_name, step, message) => {
    expect(refused(step, [...ABCD, line])).toThrow(message);
    expect(refused(step, [...ABCD, line])).toThrow(/scenes\.0\.steps\.1 \(place\): /);
  });

  it('refuses a misspelled field', () => {
    expect(refused({ ...together(row('b')), picture: { body: { layout: 'row', item: ['b'] } } } as unknown as VerbStep)).toThrow(/scenes\.0\.steps\.1\.picture\.body/);
  });

  it('is not offered to an authoring model', () => {
    const script = { id: 's', elements: ABCD, start: { show: ['a'], line: 'A.' }, scenes: [{ title: 'S', steps: [] as VerbStep[] }] };
    expect(agentScriptSchema.safeParse(script).success).toBe(true);
    expect(agentScriptSchema.safeParse({ ...script, scenes: [{ title: 'S', steps: [together(row('a'))] }] }).success).toBe(false);
    expect(agentScriptSchema.safeParse({ ...script, start: undefined }).success).toBe(false);
  });
});
