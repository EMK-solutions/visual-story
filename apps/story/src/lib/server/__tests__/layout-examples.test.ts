import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  AREA_TEMPLATE_NAMES,
  ARRANGEMENTS,
  DESIGN_LIMITS,
  DIAGRAMS,
  ELEMENT_FIELDS,
  PANEL_TYPE_NAMES,
  SNAPSHOT_FIELDS,
  assembleFreeStory,
  assembleKeyFrames,
  resolveWorldStates,
  type ElementState,
  type Staging,
} from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { frameOfShape, type StoryShape } from '@/lib/story-format';
import { LAYOUTS_DIR, type LayoutPart as AnyPart } from '../guide-layouts';
import { isKnownIcon } from '../icons';

/**
 * The advice per layout (RS P4.3) against the engine: every example assembles without faults in the sizes it is
 * for, and what the texts promise of numbers of things, sizes and letters is true.
 */

/** The parts with a picture of one size; `over` (`over-examples.test.ts`) and `changes` have examples of their own. */
type LayoutPart = Exclude<AnyPart, 'over' | 'changes'>;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

interface Picture {
  name: string;
  shape: StoryShape;
  staging: Staging;
}

const BESIDE: Picture[] = [
  { name: 'beside 60%', shape: '16:9', staging: { kind: 'beside', side: 'left', share: 60 } },
  { name: 'beside 70%', shape: '16:9', staging: { kind: 'beside', side: 'right', share: 70 } },
];
const STACKED: Picture[] = [
  { name: 'stacked 50%', shape: '9:16', staging: { kind: 'stacked', speaker: 'bottom', share: 50 } },
  { name: 'stacked 60%', shape: '9:16', staging: { kind: 'stacked', speaker: 'top', share: 60 } },
];
const TALL: Picture[] = [{ name: 'a whole tall picture', shape: '9:16', staging: { kind: 'content' } }];
const [STACKED_50] = STACKED as [Picture, Picture];

const PICTURES: Readonly<Record<LayoutPart, Picture[]>> = { beside: BESIDE, stacked: STACKED, vertical: TALL };
const PARTS = Object.keys(PICTURES) as LayoutPart[];

const textOf = async (name: string): Promise<string> => (await readFile(path.join(LAYOUTS_DIR, `${name}.md`), 'utf8')).replace(/\r\n?/g, '\n');

async function exampleOf(part: LayoutPart | 'changes-16x9' | 'changes-9x16'): Promise<Json> {
  const fences = [...(await textOf(part)).matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1] ?? '');
  expect(fences).toHaveLength(1);
  const example: unknown = JSON.parse(fences[0] ?? '');
  if (!isRecord(example)) throw new Error(`The example of ${part} is no object.`);
  return example;
}

/** A part of an answer as a whole one: a scene with one beat per snapshot, each in the layout of `picture`. */
const answerOf = (part: Json, { staging }: Picture): Json => {
  const snapshots = recordsOf(part.snapshots).map((snapshot) => ({ ...snapshot, staging }));
  return { title: 'Example', ...part, snapshots, scenes: [{ id: 'one', title: 'One', beats: snapshots.map((snapshot, index) => ({ id: `b${index + 1}`, snapshotId: (snapshot as Json).id, speechSegmentId: `s${index + 1}` })) }] };
};
const segmentsOf = (part: Json) => recordsOf(part.snapshots).map((_, index) => ({ id: `s${index + 1}`, text: 'A line of the script that is spoken here.' }));

/** The faults of an answer as an animated story, and its elements in the world of the first picture. */
function assembled(part: Json, picture: Picture): { faults: string[]; states: Record<string, ElementState> } {
  const { project, faults } = assembleFreeStory({ ...answerOf(part, picture), transitions: [] }, segmentsOf(part), 'example', { requirePanelTypes: true, frame: frameOfShape(picture.shape) });
  return { faults, states: project === null ? {} : resolveWorldStates(project.story.elements, project.story.snapshots[0]?.states ?? {}) };
}

describe.each(PARTS)('the example of %s.md', (part) => {
  it.each(PICTURES[part])('has no faults in $name, as a story and as a storyboard', async (picture) => {
    const example = await exampleOf(part);
    expect(assembled(example, picture).faults).toEqual([]);
    const storyboard = assembleKeyFrames({ ...answerOf(example, picture), keyVisuals: [] }, segmentsOf(example), 'example', { frame: frameOfShape(picture.shape) });
    expect(storyboard.faults).toEqual([]);
    expect(storyboard.project).not.toBeNull();
  });

  it('is written with known fields, templates, diagrams, panel types and icons', async () => {
    const example = await exampleOf(part);
    const text = JSON.stringify(example);
    for (const element of recordsOf(example.elements)) expect(Object.keys(element).filter((key) => !(ELEMENT_FIELDS as readonly string[]).includes(key))).toEqual([]);
    for (const snapshot of recordsOf(example.snapshots)) {
      expect(Object.keys(snapshot).filter((key) => !(SNAPSHOT_FIELDS as readonly string[]).includes(key))).toEqual([]);
      const template = isRecord(snapshot.areas) ? snapshot.areas.template : undefined;
      if (typeof template === 'string') expect(AREA_TEMPLATE_NAMES).toContain(template);
      for (const entry of isRecord(snapshot.contents) ? Object.values(snapshot.contents).filter(isRecord) : []) {
        if ('diagram' in entry) expect(DIAGRAMS).toContain(entry.diagram);
        if ('arrange' in entry) expect(ARRANGEMENTS).toContain(entry.arrange);
      }
    }
    for (const [, type] of text.matchAll(/"kind":"panel"(?:,"type":"(\w+)")?/g)) expect(PANEL_TYPE_NAMES).toContain(type);
    const icons = [...text.matchAll(/"(lucide:[a-z0-9-]+)"/g)].map((match) => match[1] ?? '');
    expect(icons.length).toBeGreaterThan(0);
    expect(icons.filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });
});

describe('the examples of a change', () => {
  const WIDE_WHOLE: Picture = { name: 'a whole wide picture', shape: '16:9', staging: { kind: 'content' } };
  const CHANGES = [
    ...BESIDE.map((from) => ({ file: 'changes-16x9' as const, from, to: WIDE_WHOLE, where: from.name })),
    ...STACKED.map((from) => ({ file: 'changes-9x16' as const, from, to: TALL[0] as Picture, where: from.name })),
  ];

  it.each(CHANGES)('go from $where to a whole picture without faults, as a story and as a storyboard', async ({ file, from, to }) => {
    const example = await exampleOf(file);
    const answer = answerOf(example, from);
    const [first, second] = recordsOf(answer.snapshots) as [Json, Json];
    const changed = [first, { ...second, staging: to.staging }] as const;
    const frame = frameOfShape(from.shape);
    const transitions = [{ id: 't1', fromSnapshotId: first.id, toSnapshotId: second.id, durationSeconds: 1.2, ease: 'settle' }];
    expect(assembleFreeStory({ ...answer, snapshots: changed, transitions }, segmentsOf(example), 'change', { requirePanelTypes: true, frame }).faults).toEqual([]);

    const hint = { moves: ['move', 'build'], text: 'The figure steps aside while the three steps arrive.', keeps: ['hours'] };
    const keyVisuals = [{ id: 'hours', name: 'The hours', role: 'How long an answer takes.', elementId: 'hours' }];
    const storyboard = assembleKeyFrames({ ...answer, keyVisuals, snapshots: [first, { ...changed[1], hint }] }, segmentsOf(example), 'change', { frame });
    expect(storyboard.faults).toEqual([]);
    expect(storyboard.project).not.toBeNull();
    // A title that gets new words is another element: code takes it out of what stays.
    const keepsTitle = assembleKeyFrames({ ...answer, keyVisuals, snapshots: [first, { ...changed[1], hint: { ...hint, keeps: ['title', 'hours'] } }] }, segmentsOf(example), 'change', { frame });
    expect(keepsTitle.faults).toEqual([]);
    expect(keepsTitle.sheet?.rows[1]?.hint?.keeps).toEqual(['hours']);
  });

  it.each(['changes-16x9', 'changes-9x16'] as const)('%s has panel types and icons that are known', async (file) => {
    const text = JSON.stringify(await exampleOf(file));
    for (const [, type] of text.matchAll(/"kind":"panel"(?:,"type":"(\w+)")?/g)) expect(PANEL_TYPE_NAMES).toContain(type);
    expect([...text.matchAll(/"(lucide:[a-z0-9-]+)"/g)].map((match) => match[1] ?? '').filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });
});

describe('the texts of the layouts', () => {
  it.each(['intro', ...PARTS, 'changes', 'changes-key-frames', 'changes-animated', 'changes-16x9', 'changes-9x16'])('%s.md keeps out what the guide does not teach', async (name) => {
    const text = (await textOf(name)).toLowerCase();
    for (const word of ['walkthrough', '"lit"', 'nav-main', '"nav"', 'compact']) expect(text).not.toContain(word);
  });
});

// ---- The numbers the texts promise --------------------------------------------------

interface CardDesign {
  width: number;
  height: number;
  icon: { x: number; y: number; size: number };
  name: { x: number; y: number; width: number; height: number; lines?: 2; align: 'left' | 'center' };
}

/** The panels as the texts give them. */
const UPRIGHT: CardDesign = { width: 340, height: 570, icon: { x: 70, y: 60, size: 200 }, name: { x: 16, y: 320, width: 308, height: 190, lines: 2, align: 'center' } };
const FLAT_BESIDE: CardDesign = { width: 900, height: 150, icon: { x: 25, y: 20, size: 110 }, name: { x: 165, y: 30, width: 700, height: 90, align: 'left' } };
const FLAT: CardDesign = { width: 700, height: 230, icon: { x: 40, y: 45, size: 140 }, name: { x: 212, y: 30, width: 460, height: 170, lines: 2, align: 'left' } };
const SQUARE: CardDesign = { width: 320, height: 360, icon: { x: 80, y: 40, size: 160 }, name: { x: 16, y: 230, width: 288, height: 90, align: 'center' } };
const withIcon = (design: CardDesign, size: number): CardDesign => ({ ...design, icon: { ...design.icon, size } });

const LONG_NAMES = ['Credit check', 'Pick and pack', 'Customer pays', 'Right team', 'Ready draft', 'Role brief'];
const SHORT_NAMES = ['Papers', 'Invoice', 'Payment', 'Review', 'Training', 'Delivery'];

const templateOf = ({ width, height, icon, name }: CardDesign, type: string): Json => ({
  tone: 'primary',
  content: {
    kind: 'panel',
    type,
    width,
    height,
    paper: 'dark',
    children: [
      { id: 'icon', content: { kind: 'icon', icon: 'lucide:user', shape: 'rounded' }, box: { x: icon.x, y: icon.y, width: icon.size, height: icon.size } },
      { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: name.align, ...(name.lines === undefined ? {} : { lines: name.lines, lineHeight: 'tight' }) }, box: { x: name.x, y: name.y, width: name.width, height: name.height } },
    ],
  },
});

const TITLE: Json = { id: 'title', content: { kind: 'text', text: 'Where orders wait', style: 'title', align: 'left' } };
const PICTURE: Json = { id: 'parcel', content: { kind: 'icon', icon: 'lucide:package', shape: 'circle' } };

interface Cards {
  design: CardDesign;
  names: string[];
  main: (ids: string[]) => Json;
  type?: string;
  /** With a picture in an area `picture` of its own. */
  areas?: Json;
}

const idsOf = (names: readonly string[]): string[] => names.map((_, index) => `c${index + 1}`);

/** Cards of an icon and a name under a title. */
function cards({ design, names, main, type = 'card', areas }: Cards): Json {
  const ids = idsOf(names);
  return {
    templates: { card: templateOf(design, type) },
    elements: [TITLE, ...(areas === undefined ? [] : [PICTURE]), ...ids.map((id, index) => ({ id, use: 'card', with: { name: names[index] } }))],
    snapshots: [
      { id: 'p1', title: 'Cards', areas: areas ?? { template: 'header-main' }, contents: { header: { ids: ['title'] }, ...(areas === undefined ? {} : { picture: { ids: ['parcel'] } }), main: main(ids) } },
    ],
  };
}

const row = (ids: string[]): Json => ({ arrange: 'row', ids });
const column = (ids: string[]): Json => ({ arrange: 'column', ids });
const diagram = (name: string, fields: Json = {}) => (ids: string[]): Json => ({ diagram: name, ids, ...fields });
const down = (name: string) => diagram(name, { direction: 'down' });
const withMain = (name: string) => (ids: string[]): Json => ({ diagram: name, main: ids[0], ids: ids.slice(1) });
const LINES = ['flow', 'timeline'];

interface Promised extends Cards {
  what: string;
  pictures: Picture[];
}

const BESIDE_PICTURE: Json = { template: ['header header', 'picture main'], columns: ['40%', '1fr'] };
const UNDER_PICTURE: Json = { template: ['header', 'picture', 'main'], rows: ['auto', '28%', '1fr'] };

const PROMISES: Promised[] = [
  { what: 'three side by side', pictures: BESIDE, design: UPRIGHT, names: LONG_NAMES.slice(0, 3), main: row },
  ...LINES.map((name) => ({ what: `a ${name} of three across`, pictures: BESIDE, design: UPRIGHT, names: LONG_NAMES.slice(0, 3), main: diagram(name) })),
  ...LINES.map((name) => ({ what: `a ${name} of four down`, pictures: BESIDE, design: FLAT_BESIDE, names: LONG_NAMES.slice(0, 4), main: down(name) })),
  { what: 'a hub of five', pictures: BESIDE, design: SQUARE, names: SHORT_NAMES.slice(0, 5), main: withMain('hub') },
  { what: 'three side by side with one short word', pictures: STACKED, design: SQUARE, names: SHORT_NAMES.slice(0, 3), main: row },
  { what: 'two under one another beside a picture', pictures: STACKED, design: FLAT, names: LONG_NAMES.slice(0, 2), main: column, areas: BESIDE_PICTURE },
  { what: 'three under one another across the width', pictures: STACKED, design: FLAT, names: LONG_NAMES.slice(0, 3), main: column },
  ...LINES.flatMap((name) => [2, 3].map((count) => ({ what: `a ${name} of ${count} down`, pictures: STACKED, design: FLAT, names: LONG_NAMES.slice(0, count), main: down(name) }))),
  { what: 'a cycle of four', pictures: [...BESIDE, ...STACKED], design: SQUARE, names: SHORT_NAMES.slice(0, 4), main: diagram('cycle') },
  { what: 'a tree with three below', pictures: [...BESIDE, ...STACKED, ...TALL], design: SQUARE, names: SHORT_NAMES.slice(0, 4), main: withMain('tree') },
  ...[3, 4, 5].map((count) => ({ what: `a column of ${count}`, pictures: TALL, design: FLAT, names: LONG_NAMES.slice(0, count), main: column })),
  ...LINES.flatMap((name) => [4, 5].map((count) => ({ what: `a ${name} of ${count} down`, pictures: TALL, design: FLAT, names: LONG_NAMES.slice(0, count), main: down(name) }))),
  ...LINES.map((name) => ({ what: `a ${name} of three down under a picture`, pictures: TALL, design: FLAT, names: LONG_NAMES.slice(0, 3), main: down(name), areas: UNDER_PICTURE })),
  { what: 'a cycle of five', pictures: TALL, design: SQUARE, names: SHORT_NAMES.slice(0, 5), main: diagram('cycle') },
  {
    what: 'a row of two in an area of its own, something under it',
    pictures: TALL,
    design: SQUARE,
    names: SHORT_NAMES.slice(0, 2),
    main: row,
    areas: { template: ['header', 'main', 'picture'], rows: ['auto', '30%', '1fr'] },
  },
];

/** The two sides of `compare`, `each` panels under one another in both. */
function compared(design: CardDesign, each: number): Json {
  const names = SHORT_NAMES.slice(0, 2 * each);
  const ids = idsOf(names);
  const contents = { header: { ids: ['title'] }, before: column(ids.slice(0, each)), after: column(ids.slice(each)) };
  return { ...cards({ design, names, main: row }), snapshots: [{ id: 'p1', title: 'Compare', areas: { template: 'compare' }, contents }] };
}

interface Figure {
  value: number;
  suffix?: string;
  label?: string;
}
const figureElement = (id: string, { value, suffix, label = 'for a credit check' }: Figure): Json => ({
  id,
  look: { surface: 'none' },
  content: { kind: 'figure', value, ...(suffix === undefined ? {} : { suffix }), label },
});

/** A figure in the column beside two flat panels. */
function figureBeside(width: string, written: Figure): Json {
  const part = cards({ design: FLAT, names: LONG_NAMES.slice(0, 2), main: column, areas: { ...BESIDE_PICTURE, columns: [width, '1fr'] } });
  return { ...part, elements: recordsOf(part.elements).map((element) => (element.id === 'parcel' ? figureElement('parcel', written) : element)) };
}

/** A figure across the whole width, in one column with `under` flat panels under it. */
function figureOver(design: CardDesign, written: Figure, under: number): Json {
  const part = cards({ design, names: LONG_NAMES.slice(0, under), main: (ids) => column(['number', ...ids]) });
  return { ...part, elements: [...recordsOf(part.elements), figureElement('number', written)] };
}

/** Figures of a longer value: with words, with four digits, with a long label. */
const LONGER: Figure[] = [{ value: 4, suffix: ' weeks' }, { value: 19, suffix: ' days' }, { value: 1200, suffix: ' orders' }, { value: 4, suffix: ' h', label: 'until the first answer comes' }];

describe('what the texts promise', () => {
  it.each(PROMISES.flatMap(({ pictures, ...promise }) => pictures.map((picture) => ({ ...promise, picture, where: picture.name }))))('$what passes in $where', ({ picture, ...promise }) => {
    expect(assembled(cards(promise), picture).faults).toEqual([]);
  });

  it.each(STACKED)('has room for a short figure beside a list only in a column of 40%, in $name', (picture) => {
    const short: Figure[] = [{ value: 4, suffix: ' h' }, { value: 12, suffix: ' %' }, { value: 4, label: 'weeks to the offer' }];
    for (const figure of short) {
      expect(assembled(figureBeside('40%', figure), picture).faults).toEqual([]);
      expect(assembled(figureBeside('35%', figure), picture).faults.join('\n')).toContain('numbers too small');
    }
    for (const figure of LONGER) expect(assembled(figureBeside('40%', figure), picture).faults.join('\n')).toContain('numbers too small');
  });

  it('stands a longer figure over one or two flat panels, as alone it leaves the bottom of a stacked picture empty', () => {
    const [, large] = STACKED as [Picture, Picture];
    for (const figure of LONGER) {
      expect(assembled(figureOver(FLAT, figure, 0), large).faults.join('\n')).toMatch(/the bottom \d+% of the place the animation has is empty/);
      for (const picture of STACKED) for (const under of [1, 2]) expect(assembled(figureOver(FLAT, figure, under), picture).faults).toEqual([]);
    }
  });

  it.each(BESIDE)('has room for a short figure alone and a longer one over facts in $name', (picture) => {
    expect(assembled(figureOver(FLAT_BESIDE, { value: 19, suffix: ' days' }, 0), picture).faults).toEqual([]);
    for (const under of [1, 2]) expect(assembled(figureOver(FLAT_BESIDE, { value: 250, suffix: ' orders' }, under), picture).faults).toEqual([]);
  });

  it('leaves the bottom empty under a longer figure alone in the narrow picture beside a speaker', () => {
    const [narrow] = BESIDE as [Picture, Picture];
    expect(assembled(figureOver(FLAT_BESIDE, { value: 250, suffix: ' orders' }, 0), narrow).faults.join('\n')).toContain('is empty');
  });

  it.each(TALL)('has room for a figure with two or three facts under it in $name', (picture) => {
    for (const figure of LONGER) for (const under of [2, 3]) expect(assembled(figureOver(FLAT, figure, under), picture).faults).toEqual([]);
  });

  it.each([...BESIDE, ...STACKED, ...TALL])('compares with panels about as wide as high in $name', (picture) => {
    for (const each of [1, 2]) expect(assembled(compared(SQUARE, each), picture).faults).toEqual([]);
  });

  it.each([BESIDE[0] as Picture, ...STACKED, ...TALL])('has too little room for flat panels in a cycle and in compare in $name', (picture) => {
    const cycle = cards({ design: FLAT, names: SHORT_NAMES.slice(0, 4), main: diagram('cycle') });
    for (const part of [cycle, compared(FLAT, 1)]) expect(assembled(part, picture).faults.join('\n')).toContain('too small for their icons');
  });

  it('draws three flat panels down at 80% in the smaller stacked picture, so an icon needs 121 of its units', () => {
    for (const name of LINES) {
      const three = (icon: number) => assembled(cards({ design: withIcon(FLAT, icon), names: LONG_NAMES.slice(0, 3), main: down(name) }), STACKED_50);
      expect((three(140).states.c1?.width ?? 0) / FLAT.width).toBeCloseTo(0.8, 2);
      expect(three(110).states['c1--icon']?.width).toBeCloseTo(88, 0);
      expect(three(121).states['c1--icon']?.width).toBeGreaterThan(DESIGN_LIMITS.iconSize);
      expect(three(121).faults).toEqual([]);
      for (const small of [110, 120]) expect(three(small).faults.join('\n')).toContain('too small for their icons');
    }
  });

  it('gives a cell beside a speaker 300 to 370 of width', () => {
    const widths = BESIDE.map((picture) => assembled(cards({ design: UPRIGHT, names: LONG_NAMES.slice(0, 3), main: row }), picture).states.c1?.width ?? 0);
    expect(widths.map(Math.round)).toEqual([304, 368]);
  });

  it('draws a bar 1500 wide at about two thirds, and one 900 wide at its size or larger', () => {
    const bar = (width: number): CardDesign => ({ width, height: 160, icon: { x: 30, y: 20, size: 120 }, name: { x: 180, y: 30, width: width - 210, height: 100, align: 'left' } });
    for (const picture of [BESIDE[0] as Picture, ...STACKED, ...TALL]) {
      const drawn = (width: number) => assembled(cards({ design: bar(width), names: LONG_NAMES.slice(0, 3), main: column, type: 'bar' }), picture);
      const share = (drawn(1500).states.c1?.width ?? 0) / 1500;
      expect(share).toBeGreaterThan(0.6);
      expect(share).toBeLessThan(0.67);
      expect((drawn(900).states.c1?.width ?? 0) / 900).toBeGreaterThanOrEqual(1);
      expect(drawn(900).faults).toEqual([]);
    }
  });

  it.each([...BESIDE.map((picture) => ({ picture, text: 'Customer teams answer sooner', letters: 28 })), ...[...STACKED, ...TALL].map((picture) => ({ picture, text: 'Hiring takes nineteen days', letters: 26 }))])(
    'has room for a title of $letters letters at full size in $picture.name',
    ({ picture, text, letters }) => {
      expect(text).toHaveLength(letters);
      const part: Json = { elements: [{ ...TITLE, content: { kind: 'text', text, style: 'title', align: 'left' } }, PICTURE], snapshots: [{ id: 'p1', title: 'Title', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['parcel'] } } }] };
      const { faults, states } = assembled(part, picture);
      expect(faults).toEqual([]);
      expect(Math.round(states.title?.height ?? 0)).toBe(110);
    },
  );

  it('shows the names of a tall picture 170 to 220 high', async () => {
    const [tall] = TALL as [Picture];
    const names = [assembled(cards({ design: FLAT, names: LONG_NAMES.slice(0, 5), main: down('flow') }), tall).states['c1--name'], assembled(await exampleOf('vertical'), tall).states['check--name']];
    expect(names.map((name) => Math.round((name?.height ?? 0) / 10) * 10)).toEqual([170, 220]);
  });
});
