import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { AREA_TEMPLATE_NAMES, DIAGRAMS, ELEMENT_FIELDS, PANEL_TYPE_NAMES, SNAPSHOT_FIELDS, assembleFreeStory, assembleKeyFrames, type Staging } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { frameOfShape, type StoryShape } from '@/lib/story-format';
import { LAYOUTS_DIR } from '../guide-layouts';
import { isKnownIcon } from '../icons';

/**
 * The advice for a speaker over the picture (RS P5.2) against the engine: the example of each shape assembles without
 * faults in both corners, alone and after every other layout, and the numbers of things the texts promise fit.
 */

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const recordsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

interface Corner {
  name: string;
  shape: StoryShape;
  staging: Extract<Staging, { kind: 'over' }>;
  file: 'over-16x9' | 'over-9x16';
  /** The example is written for the other corner. */
  isMirrored: boolean;
}
const CORNERS: Corner[] = [
  { name: '16:9, left', shape: '16:9', staging: { kind: 'over', corner: 'bottom-left' }, file: 'over-16x9', isMirrored: false },
  { name: '16:9, right', shape: '16:9', staging: { kind: 'over', corner: 'bottom-right' }, file: 'over-16x9', isMirrored: true },
  { name: '9:16, left', shape: '9:16', staging: { kind: 'over', corner: 'bottom-left' }, file: 'over-9x16', isMirrored: true },
  { name: '9:16, right', shape: '9:16', staging: { kind: 'over', corner: 'bottom-right' }, file: 'over-9x16', isMirrored: false },
];
const FILES = ['over-16x9', 'over-9x16'] as const;

const textOf = async (name: string): Promise<string> => (await readFile(path.join(LAYOUTS_DIR, `${name}.md`), 'utf8')).replace(/\r\n?/g, '\n');

async function writtenExample(file: Corner['file']): Promise<Json> {
  const fences = [...(await textOf(file)).matchAll(/```json\n([\s\S]*?)```/g)].map((match) => match[1] ?? '');
  expect(fences).toHaveLength(1);
  const example: unknown = JSON.parse(fences[0] ?? '');
  if (!isRecord(example)) throw new Error(`The example of ${file} is no object.`);
  return example;
}

const mirroredRows = (rows: readonly string[]): string[] => rows.map((row) => row.split(' ').reverse().join(' '));
const mirroredAreas = ({ template, columns, ...areas }: Json): Json => ({ ...areas, template: mirroredRows(template as string[]), columns: [...(columns as string[])].reverse() });

/** The example for a corner. */
async function exampleFor({ file, isMirrored }: Corner): Promise<Json> {
  const example = await writtenExample(file);
  if (!isMirrored) return example;
  return { ...example, snapshots: recordsOf(example.snapshots).map((snapshot) => ({ ...snapshot, areas: mirroredAreas(snapshot.areas as Json) })) };
}

/** A whole answer: a scene with one beat per snapshot. */
const answerOf = (part: Json, snapshots: readonly Json[]): Json => ({
  title: 'Example',
  ...part,
  snapshots,
  scenes: [{ id: 'one', title: 'One', beats: snapshots.map(({ id }, index) => ({ id: `b${index + 1}`, snapshotId: id, speechSegmentId: `s${index + 1}` })) }],
});
const segmentsOf = (count: number) => Array.from({ length: count }, (_, index) => ({ id: `s${index + 1}`, text: 'A line of the script that is spoken here.' }));

/** A part of an answer as an animated story, every picture with the speaker in the corner. */
const storyOf = (part: Json, { staging, shape }: Pick<Corner, 'staging' | 'shape'>) => {
  const snapshots = recordsOf(part.snapshots).map((snapshot) => ({ ...snapshot, staging }));
  return assembleFreeStory({ ...answerOf(part, snapshots), transitions: [] }, segmentsOf(snapshots.length), 'example', { requirePanelTypes: true, frame: frameOfShape(shape) });
};

describe('the examples of a speaker over the picture', () => {
  it.each(CORNERS)('have no faults in $name, as a story and as a storyboard', async (corner) => {
    const example = await exampleFor(corner);
    expect(storyOf(example, corner).faults).toEqual([]);
    const snapshots = recordsOf(example.snapshots).map((snapshot) => ({ ...snapshot, staging: corner.staging }));
    const storyboard = assembleKeyFrames({ ...answerOf(example, snapshots), keyVisuals: [] }, segmentsOf(1), 'example', { frame: frameOfShape(corner.shape) });
    expect(storyboard.faults).toEqual([]);
    expect(storyboard.project).not.toBeNull();
  });

  it('are mirrored as the texts say', async () => {
    const areasOf = async (corner: Corner): Promise<Json> => recordsOf((await exampleFor(corner)).snapshots)[0]?.areas as Json;
    const [wide, tall] = [await areasOf(CORNERS[1] as Corner), await areasOf(CORNERS[2] as Corner)];
    expect(wide).toMatchObject({ template: ['header header', 'main lead', 'main .'], columns: ['1fr', '30%'] });
    expect(await textOf('over-16x9')).toContain('(`"main lead"`, `"main ."`, `["1fr", "30%"]`)');
    expect(tall).toMatchObject({ template: ['header header', 'main main', '. total'] });
    expect(await textOf('over-9x16')).toContain('for the left one write `". total"`');
  });

  /** The areas of an example with its cell above or beside the speaker left empty, by the words of the text. */
  const withoutCell = (example: Json, corner: Corner): Json => {
    const name = corner.shape === '16:9' ? 'lead' : 'total';
    const snapshots = recordsOf(example.snapshots).map((snapshot) => {
      const { [name]: _left, ...contents } = snapshot.contents as Json;
      const areas = snapshot.areas as Json;
      return { ...snapshot, contents, areas: { ...areas, template: (areas.template as string[]).map((row) => row.replace(name, '.')) } };
    });
    return { ...example, elements: recordsOf(example.elements).filter(({ id }) => id !== 'days'), snapshots };
  };

  it.each(CORNERS)('have no faults with nothing in the cell above or beside the speaker, in $name', async (corner) => {
    const example = await exampleFor(corner);
    expect(storyOf(withoutCell(example, corner), corner).faults).toEqual([]);
    expect(await textOf('over-16x9')).toContain('write `". main"` for `"lead main"` and leave out `lead`');
    expect(await textOf('over-9x16')).toContain('write `". ."` for `"total ."` and leave out `total`');
  });

  it.each(CORNERS)('have no faults with a margin of 160, in $name', async (corner) => {
    const example = await exampleFor(corner);
    const snapshots = recordsOf(example.snapshots).map((snapshot) => ({ ...snapshot, areas: { ...(snapshot.areas as Json), margin: 160 } }));
    expect(storyOf({ ...example, snapshots }, corner).faults.join('\n')).not.toContain('the speaker in the bottom');
  });

  it.each(CORNERS)('have room for a logo where the text puts it, in $name', async (corner) => {
    const example = await exampleFor(corner);
    const [title, ...others] = recordsOf(example.elements) as [Json, ...Json[]];
    const logo: Json = { id: 'logo', content: { kind: 'icon', icon: 'lucide:truck', shape: 'rounded' } };
    const isWide = corner.shape === '16:9';
    const long = { ...title, content: { ...(title.content as Json), text: 'What winter orders tell us'.slice(0, 25) } };
    const written = /A logo stands beside a title of at most 25 letters: `(.+?)`\. The example/.exec(await textOf('over-16x9'))?.[1] ?? '';
    const contents: Json = isWide ? (JSON.parse(`{${written}}`) as Json) : { total: JSON.parse(/a logo \(`(.+?)`\)/.exec(await textOf('over-9x16'))?.[1] ?? '{}') };
    const snapshots = recordsOf(example.snapshots).map((snapshot) => ({ ...snapshot, contents: { ...(snapshot.contents as Json), ...contents } }));
    const elements = [isWide ? long : title, ...others.filter(({ id }) => isWide || id !== 'days'), logo];
    expect(storyOf({ ...example, elements, snapshots }, corner).faults).toEqual([]);
  });

  it.each(CORNERS)('hold a figure of at most seven characters in $name, and no longer one', async (corner) => {
    const example = await exampleFor(corner);
    const faultsWith = (value: number, suffix: string, label = 'in all'): string[] => {
      const elements = recordsOf(example.elements).map((element) => (element.id === 'days' ? { ...element, content: { kind: 'figure', value, suffix, label } } : element));
      return storyOf({ ...example, elements }, corner).faults;
    };
    expect(await textOf('over')).toContain('a figure of at most seven characters like `4 weeks`');
    for (const [value, suffix] of [[4, ' weeks'], [19, ' days'], [98, ' %']] as const) expect(faultsWith(value, suffix)).toEqual([]);
    expect(faultsWith(1200, ' orders').join('\n')).toContain('"days"');
    expect(faultsWith(1200, '', 'orders')).toEqual([]);
    if (corner.shape === '9:16') expect(faultsWith(12, ' weeks').join('\n')).toContain('"days"');
  });

  it('reach under a speaker in the other corner when they are not mirrored', async () => {
    const [left, right] = CORNERS as [Corner, Corner];
    expect(storyOf(await exampleFor(left), right).faults.join('\n')).toContain('the speaker in the bottom right corner covers "');
  });

  it.each(FILES)('%s is written with known fields, templates, diagrams, panel types and icons', async (file) => {
    const example = await writtenExample(file);
    const text = JSON.stringify(example);
    for (const element of recordsOf(example.elements)) expect(Object.keys(element).filter((key) => !(ELEMENT_FIELDS as readonly string[]).includes(key))).toEqual([]);
    for (const snapshot of recordsOf(example.snapshots)) {
      expect(Object.keys(snapshot).filter((key) => !(SNAPSHOT_FIELDS as readonly string[]).includes(key))).toEqual([]);
      for (const entry of Object.values(snapshot.contents as Json).filter(isRecord)) if ('diagram' in entry) expect(DIAGRAMS).toContain(entry.diagram);
    }
    const types = [...text.matchAll(/"kind":"panel"(?:,"type":"(\w+)")?/g)].map((match) => match[1]);
    expect(types.length).toBeGreaterThan(0);
    for (const type of types) expect(PANEL_TYPE_NAMES).toContain(type);
    const icons = [...text.matchAll(/"(lucide:[a-z0-9-]+)"/g)].map((match) => match[1] ?? '');
    expect(icons.length).toBeGreaterThan(0);
    expect(icons.filter((icon) => !isKnownIcon(icon))).toEqual([]);
  });
});

describe('the examples after another layout', () => {
  const FIGURE: Json = { areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['days'] } } };
  /** A figure alone leaves the bottom of a whole tall picture empty, so there it stands under the three panels. */
  const FIGURE_UNDER: Json = {
    areas: { template: ['header', 'main', 'total'], rows: ['auto', '1fr', '25%'] },
    contents: { header: { ids: ['title'] }, main: { diagram: 'flow', direction: 'down', ids: ['check', 'pack', 'ship'], size: 'large' }, total: { ids: ['days'] } },
  };
  interface Before {
    where: string;
    staging: Staging;
    picture: Json;
  }
  const BEFORE: Readonly<Record<StoryShape, Before[]>> = {
    '16:9': [
      { where: 'beside 60%', staging: { kind: 'beside', side: 'left', share: 60 }, picture: FIGURE },
      { where: 'beside 70%', staging: { kind: 'beside', side: 'right', share: 70 }, picture: FIGURE },
      { where: 'a whole picture', staging: { kind: 'content' }, picture: FIGURE },
    ],
    '9:16': [
      { where: 'stacked 50%', staging: { kind: 'stacked', speaker: 'bottom', share: 50 }, picture: FIGURE },
      { where: 'stacked 60%', staging: { kind: 'stacked', speaker: 'top', share: 60 }, picture: FIGURE },
      { where: 'a whole picture', staging: { kind: 'content' }, picture: FIGURE_UNDER },
    ],
  };

  it.each(CORNERS.flatMap((corner) => BEFORE[corner.shape].map((before) => ({ corner, before, where: before.where, name: corner.name }))))('have no faults after $where, in $name', async ({ corner, before }) => {
    const example = await exampleFor(corner);
    const [second] = recordsOf(example.snapshots) as [Json];
    const first: Json = { id: 'p1', title: 'Before', staging: before.staging, ...before.picture };
    const after: Json = { ...second, staging: corner.staging };
    const frame = frameOfShape(corner.shape);
    const transitions = [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: after.id, durationSeconds: 1.2, ease: 'settle' }];
    expect(assembleFreeStory({ ...answerOf(example, [first, after]), transitions }, segmentsOf(2), 'after', { requirePanelTypes: true, frame }).faults).toEqual([]);

    const hint = { moves: ['move', 'build'], text: 'The figure steps aside while the three steps arrive.', keeps: ['days'] };
    const keyVisuals = [{ id: 'days', name: 'The days', role: 'How long an order takes.', elementId: 'days' }];
    const storyboard = assembleKeyFrames({ ...answerOf(example, [first, { ...after, hint }]), keyVisuals }, segmentsOf(2), 'after', { frame });
    expect(storyboard.faults).toEqual([]);
    expect(storyboard.project).not.toBeNull();
  });
});

describe('the texts for a speaker over the picture', () => {
  it.each(['over', ...FILES])('%s.md keeps out what the guide does not teach', async (name) => {
    const text = (await textOf(name)).toLowerCase();
    for (const word of ['walkthrough', '"lit"', 'nav-main', '"nav"', 'compact']) expect(text).not.toContain(word);
  });

  it('name templates that the guide has', async () => {
    const named = ['header-main', 'compare', 'columns'];
    for (const name of named) {
      expect(await textOf('over')).toContain(`\`${name}\``);
      expect(AREA_TEMPLATE_NAMES).toContain(name);
    }
  });
});

// ---- The numbers the texts promise --------------------------------------------------

interface CardDesign {
  width: number;
  height: number;
  icon: { x: number; y: number; size: number };
  name: { x: number; y: number; width: number; height: number; lines?: 2; align: 'left' | 'center' };
}

const UPRIGHT: CardDesign = { width: 340, height: 570, icon: { x: 75, y: 60, size: 190 }, name: { x: 12, y: 310, width: 316, height: 190, lines: 2, align: 'center' } };
const SLIM: CardDesign = { width: 280, height: 540, icon: { x: 60, y: 90, size: 160 }, name: { x: 12, y: 350, width: 256, height: 90, align: 'center' } };
const FLAT: CardDesign = { width: 700, height: 230, icon: { x: 40, y: 45, size: 140 }, name: { x: 212, y: 30, width: 460, height: 170, lines: 2, align: 'left' } };
const SQUARE: CardDesign = { width: 320, height: 360, icon: { x: 80, y: 40, size: 160 }, name: { x: 16, y: 230, width: 288, height: 90, align: 'center' } };
const LONG_NAMES = ['Credit check', 'Pick and pack', 'Customer pays', 'Right team'];
const SHORT_NAMES = ['Papers', 'Invoice', 'Payment', 'Review', 'Training'];

const templateOf = ({ width, height, icon, name }: CardDesign): Json => ({
  tone: 'primary',
  content: {
    kind: 'panel',
    type: 'card',
    width,
    height,
    paper: 'dark',
    children: [
      { id: 'icon', content: { kind: 'icon', icon: 'lucide:user', shape: 'rounded' }, box: { x: icon.x, y: icon.y, width: icon.size, height: icon.size } },
      { id: 'name', content: { kind: 'text', text: '{{name}}', style: 'title', align: name.align, ...(name.lines === undefined ? {} : { lines: name.lines, lineHeight: 'tight' }) }, box: { x: name.x, y: name.y, width: name.width, height: name.height } },
    ],
  },
});

/** The grids of the guide for the corner each is written for, with a figure in the cell above or beside the speaker. */
const GRIDS: Readonly<Record<Corner['file'], Json>> = {
  'over-16x9': { template: ['header header', 'lead main', '. main'], columns: ['30%', '1fr'], rows: ['auto', '27%', '1fr'] },
  'over-9x16': { template: ['header header', 'main main', 'lead .'], columns: ['1fr', '1fr'], rows: ['auto', '1fr', '38%'] },
};

interface Promised {
  what: string;
  design: CardDesign;
  names: string[];
  main: (ids: string[]) => Json;
}

/** Cards of an icon and a name under a title, beside a figure. */
function cards({ design, names, main }: Omit<Promised, 'what'>, { file, isMirrored }: Corner): Json {
  const ids = names.map((_, index) => `c${index + 1}`);
  return {
    templates: { card: templateOf(design) },
    elements: [
      { id: 'title', content: { kind: 'text', text: 'Where orders wait', style: 'title', align: 'left' } },
      { id: 'days', tone: 'accent', look: { surface: 'none' }, content: { kind: 'figure', value: 2, suffix: ' days', label: 'in all' } },
      ...ids.map((id, index) => ({ id, use: 'card', with: { name: names[index] } })),
    ],
    snapshots: [{ id: 'p1', title: 'Cards', areas: isMirrored ? mirroredAreas(GRIDS[file]) : GRIDS[file], contents: { header: { ids: ['title'] }, lead: { ids: ['days'] }, main: main(ids) } }],
  };
}

const row = (ids: string[]): Json => ({ arrange: 'row', ids });
const column = (ids: string[]): Json => ({ arrange: 'column', ids });
const diagram = (name: string, fields: Json = {}) => (ids: string[]): Json => ({ diagram: name, ids, ...fields });
const withMain = (name: string) => (ids: string[]): Json => ({ diagram: name, main: ids[0], ids: ids.slice(1) });

const PROMISES: Readonly<Record<StoryShape, Promised[]>> = {
  '16:9': [
    { what: 'three upright panels side by side', design: UPRIGHT, names: LONG_NAMES.slice(0, 3), main: row },
    { what: 'four slim ones side by side', design: SLIM, names: SHORT_NAMES.slice(0, 4), main: row },
    ...[2, 3].map((count) => ({ what: `${count} flat ones one under another`, design: FLAT, names: LONG_NAMES.slice(0, count), main: column })),
    ...['flow', 'timeline'].flatMap((name) => [
      { what: `a ${name} of three across`, design: UPRIGHT, names: LONG_NAMES.slice(0, 3), main: diagram(name) },
      { what: `a ${name} of four across`, design: SLIM, names: SHORT_NAMES.slice(0, 4), main: diagram(name) },
    ]),
    { what: 'a tree of three below main', design: SQUARE, names: SHORT_NAMES.slice(0, 4), main: withMain('tree') },
    { what: 'a cycle of four', design: SQUARE, names: SHORT_NAMES.slice(0, 4), main: diagram('cycle') },
    { what: 'a hub of five in all', design: SQUARE, names: SHORT_NAMES, main: withMain('hub') },
  ],
  '9:16': [
    ...[2, 3, 4].flatMap((count) => [
      { what: `${count} flat panels one under another`, design: FLAT, names: LONG_NAMES.slice(0, count), main: column },
      { what: `a flow of ${count} down`, design: FLAT, names: LONG_NAMES.slice(0, count), main: diagram('flow', { direction: 'down' }) },
    ]),
    { what: 'two tall panels side by side', design: UPRIGHT, names: LONG_NAMES.slice(0, 2), main: row },
  ],
};

describe('what the texts promise', () => {
  it.each(CORNERS.flatMap((corner) => PROMISES[corner.shape].map((promise) => ({ ...promise, corner, name: corner.name }))))('$what fits in $name, with a figure in the other cell', ({ corner, ...promise }) => {
    expect(storyOf(cards(promise, corner), corner).faults).toEqual([]);
  });

  it('has taller cards in the advice for a flow or a timeline that leaves the bottom empty', () => {
    const low: CardDesign = { ...SLIM, height: 420, icon: { ...SLIM.icon, y: 50 }, name: { ...SLIM.name, y: 260 } };
    const wide = CORNERS.filter(({ shape }) => shape === '16:9');
    const advice = 'make its cards taller, 480 × 570 for two, 340 × 570 for three or 280 × 540 for four.';
    for (const corner of wide) {
      for (const name of ['flow', 'timeline']) expect(storyOf(cards({ design: low, names: SHORT_NAMES.slice(0, 4), main: diagram(name) }, corner), corner).faults).toEqual([expect.stringContaining(advice)]);
      expect(storyOf(cards({ design: UPRIGHT, names: SHORT_NAMES.slice(0, 4), main: diagram('flow') }, corner), corner).faults).not.toEqual([]);
    }
    const pair = (height: number): CardDesign => ({ width: 480, height, icon: { x: 160, y: 40, size: 160 }, name: { x: 12, y: height - 100, width: 456, height: 90, align: 'center' } });
    for (const corner of wide) for (const name of ['flow', 'timeline']) {
      const faultsOf = (height: number): string[] => storyOf(cards({ design: pair(height), names: SHORT_NAMES.slice(0, 2), main: diagram(name) }, corner), corner).faults;
      expect(faultsOf(300)).toEqual([expect.stringContaining(advice)]);
      expect(faultsOf(570)).toEqual([]);
    }
    // The same cards fill a whole picture too; its faults keep their words.
    const whole = (design: CardDesign, count: number, name: string): string[] => {
      const part = cards({ design, names: SHORT_NAMES.slice(0, count), main: diagram(name) }, wide[0] as Corner);
      const [snapshot] = recordsOf(part.snapshots) as [Json];
      const { lead: _lead, ...contents } = snapshot.contents as Json;
      const picture = { ...snapshot, areas: { template: 'header-main' }, contents };
      return assembleFreeStory({ ...answerOf({ ...part, elements: recordsOf(part.elements).filter(({ id }) => id !== 'days') }, [picture]), transitions: [] }, segmentsOf(1), 'whole', { requirePanelTypes: true, frame: frameOfShape('16:9') }).faults;
    };
    for (const name of ['flow', 'timeline']) expect([whole(pair(570), 2, name), whole(UPRIGHT, 3, name), whole(SLIM, 4, name)]).toEqual([[], [], []]);
  });

  it('is the room beside, above and under the title that they give', () => {
    const promise = { design: FLAT, names: LONG_NAMES.slice(0, 2), main: column };
    const sizes = CORNERS.map((corner) => {
      const areas = storyOf(cards(promise, corner), corner).project?.story.snapshots[0]?.areas ?? [];
      return ['main', 'lead'].map((name) => areas.find((area) => area.name === name)?.box).map((box) => [Math.round(box?.width ?? 0), Math.round(box?.height ?? 0)]);
    });
    const [wide, tall] = [[[1204, 770], [516, 227]], [[920, 932], [440, 638]]];
    expect(sizes).toEqual([wide, wide, tall, tall]);
  });
});
