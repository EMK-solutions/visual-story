import { describe, expect, it } from 'vitest';
import type { DrawingNode } from '../drawing';
import { assembleFreeScene } from '../free/assemble';
import { allFreeFaults } from '../free/faults';
import { KEEP_CLEAR_LIMITS, cornerGrid, keepClearFaults } from '../free/keep-clear';
import { keepClearIn } from '../staging/speaker';
import type { Staging } from '../staging/types';
import { DEMO_FRAME, SCHEMA_VERSION, VERTICAL_FRAME, type Element, type ElementState, type Frame, type Project, type SlotContent, type Snapshot } from '../types';

const LEFT = { kind: 'over', corner: 'bottom-left' } as const satisfies Staging;
const RIGHT = { kind: 'over', corner: 'bottom-right' } as const satisfies Staging;

const box = (x: number, y: number, width: number, height: number, extra: Partial<ElementState> = {}): ElementState => ({ x, y, width, height, opacity: 1, ...extra });
const of = (id: string, content: SlotContent, extra: Partial<Element> = {}): Element => ({ id, content, ...extra });
const icon = (id: string, extra: Partial<Element> = {}): Element => of(id, { kind: 'icon', icon: 'lucide:star', shape: 'circle' }, extra);
const text = (id: string, align: 'left' | 'center' | 'right' = 'left', extra: Partial<Element> = {}): Element => of(id, { kind: 'text', text: 'Source: sales', style: 'title', align }, extra);
const panel = (id: string): Element => of(id, { kind: 'group' });
const drawing = (id: string, width: number, height: number, parts: DrawingNode[]): Element => of(id, { kind: 'drawing', width, height, parts });

/** One key picture per entry, a beat each. */
function story(elements: Element[], pictures: Array<Partial<Snapshot>>, frame: Frame = DEMO_FRAME): Project {
  const snapshots = pictures.map((picture, index): Snapshot => ({ id: `p${index + 1}`, title: `P${index + 1}`, states: {}, ...picture }));
  return {
    schemaVersion: SCHEMA_VERSION,
    frame,
    speech: { segments: [{ id: 's', text: 'Words.', durationSeconds: 1 }] },
    story: {
      id: 'corner',
      elements,
      snapshots,
      sceneIds: ['main'],
      scenes: { main: { id: 'main', beats: snapshots.map(({ id }) => ({ id: `b-${id}`, snapshotId: id, speechSegmentId: 's' })) } },
      transitions: [],
    },
  };
}
const faultsOf = (elements: Element[], states: Record<string, ElementState>, staging: Staging = LEFT, frame: Frame = DEMO_FRAME): string[] => keepClearFaults(story(elements, [{ staging, states }], frame));

/** An answer of one free scene, assembled as the generation does it. */
function sceneOf(elements: unknown[], snapshot: Record<string, unknown>, staging: Staging, frame: Frame, templates?: unknown): { project: Project; faults: string[] } {
  const { project, faults } = assembleFreeScene(
    { ...(templates === undefined ? {} : { templates }), elements, snapshots: [{ id: 'p1', title: 'P1', staging, ...snapshot }], beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }], transitions: [] },
    [{ id: 's1', text: 'Words.' }],
    'corner',
    { frame },
  );
  if (project === null) throw new Error(faults.join('\n'));
  return { project, faults };
}
const TITLE = { id: 'title', content: { kind: 'text', text: 'From order to door', style: 'title', align: 'left' } };
const star = (id: string) => ({ id, content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' } });

const WIDE_PLACES = { 'bottom-left': 'x 48 to 586 and y 494 to 1032', 'bottom-right': 'x 1334 to 1872 and y 494 to 1032' } as const;

describe('keepClearIn', () => {
  it('is the slot in the corner, in pixels of the picture, and nothing in the other layouts', () => {
    const placeOf = (staging: Staging, frame: Frame) => {
      const project = story([], [{ staging }], frame);
      return keepClearIn(project, project.story.snapshots[0] as Snapshot);
    };
    expect(placeOf(LEFT, DEMO_FRAME)).toEqual([{ x: 48, y: 494, width: 538, height: 538 }]);
    expect(placeOf(RIGHT, VERTICAL_FRAME)).toEqual([{ x: 546, y: 1224, width: 486, height: 648 }]);
    for (const staging of [{ kind: 'content' }, { kind: 'speaker' }, { kind: 'beside', side: 'left' }] as Staging[]) expect(placeOf(staging, DEMO_FRAME)).toEqual([]);
    expect(placeOf({ kind: 'stacked', speaker: 'bottom' }, VERTICAL_FRAME)).toEqual([]);
  });
});

describe('the texts of the faults', () => {
  const GRIDS = {
    wideLeft: '"template": ["header header", ". main"], "columns": ["30%", "1fr"]',
    wideRight: '"template": ["header header", "main ."], "columns": ["1fr", "30%"]',
    tall: '"template": ["header", "main", "."], "rows": ["auto", "1fr", "38%"]',
  };
  it.each([
    ['16:9, left', DEMO_FRAME, LEFT, 'left', WIDE_PLACES['bottom-left'], GRIDS.wideLeft],
    ['16:9, right', DEMO_FRAME, RIGHT, 'right', WIDE_PLACES['bottom-right'], GRIDS.wideRight],
    ['9:16, left', VERTICAL_FRAME, LEFT, 'left', 'x 48 to 534 and y 1224 to 1872', GRIDS.tall],
    ['9:16, right', VERTICAL_FRAME, RIGHT, 'right', 'x 546 to 1032 and y 1224 to 1872', GRIDS.tall],
  ] as const)('name an empty cell where areas reach under the speaker: %s', (_name, frame, staging, side, place, grid) => {
    const at = keepClearIn(story([], [{ staging }], frame), { id: 'p', title: '', states: {}, staging })[0]!;
    const areas = [{ name: 'main', role: 'main' as const, level: 1 as const, box: box(0, 230, 100, 100), ids: ['a'] }];
    const project = story([icon('a')], [{ staging, areas, states: { a: box(at.x, at.y - 100, 200, 200) } }], frame);
    expect(keepClearFaults(project)).toEqual([
      `Picture "P1": the speaker in the bottom ${side} corner covers "a" (50% of it). The place ${place} of what is seen stays free. Give that corner an empty cell, ".", so that every area, a footer too, ends beside it or above it, such as ${grid}.`,
    ]);
  });

  it('give the edges of the place in a free picture, in world units through its camera', () => {
    const elements = [icon('a')];
    const start = 'Picture "P1": the speaker in the bottom left corner covers "a" (100% of it). The place x 48 to 586 and y 494 to 1032 of what is seen stays free.';
    expect(faultsOf(elements, { a: box(100, 600, 200, 200) })).toEqual([`${start} Write their boxes right of x 610 or above y 470 (world units), or aim the camera so that they stand there or out of the view, or leave them out of this picture.`]);
    const camera = { x: 1000, y: 200, width: 960, height: 540 };
    expect(keepClearFaults(story(elements, [{ staging: LEFT, camera, states: { a: box(1050, 500, 100, 100) } }]))).toEqual([
      `${start} Write their boxes right of x 1305 or above y 435 (world units), or aim the camera so that they stand there or out of the view, or leave them out of this picture.`,
    ]);
    expect(keepClearFaults(story(elements, [{ staging: RIGHT, camera, states: { a: box(1700, 500, 100, 100) } }]))[0]).toContain('Write their boxes left of x 1655 or above y 435 (world units)');
  });

  it('send a corner pin to the header row', () => {
    const { faults } = sceneOf([TITLE, star('a'), star('logo')], { areas: { template: ['header header', 'main .'], columns: ['1fr', '30%'] }, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } }, pin: { ids: ['logo'] } }, RIGHT, DEMO_FRAME);
    expect(faults.filter((fault) => fault.includes('covers "'))).toEqual([
      'Picture "P1": the speaker in the bottom right corner covers "logo" (73% of it). The place x 1334 to 1872 and y 494 to 1032 of what is seen stays free. "logo": no pin to a corner and no box by hand, but a place in an area that ends beside or above the speaker, such as the header row: "header": { "arrange": "row", "ids": ["title", "logo"] }.',
    ]);
  });

  it('offer the header row for one thing only', () => {
    const areas = [{ name: 'header', role: 'header' as const, level: 1 as const, box: box(80, 80, 1760, 110), ids: ['t'] }];
    const states = { t: box(80, 80, 600, 110), a: box(100, 600, 150, 150), b: box(300, 600, 150, 150) };
    const line = (ids: string[]): string | undefined => keepClearFaults(story([text('t'), ...ids.map((id) => icon(id))], [{ staging: LEFT, areas, states }]))[0];
    expect(line(['a'])).toContain('such as the header row');
    expect(line(['a', 'b'])).toMatch(/"a", "b": no pin to a corner and no box by hand, but a place in an area that ends beside or above the speaker\.$/);
  });

  it('give both sentences where an area and a box by hand reach under the speaker', () => {
    const areas = [{ name: 'main', role: 'main' as const, level: 1 as const, box: box(0, 230, 100, 100), ids: ['c'] }];
    const states = { c: box(0, 600, 500, 300), b: box(100, 910, 100, 100) };
    const [line] = keepClearFaults(story([panel('c'), icon('b')], [{ staging: LEFT, areas, states }]));
    expect(line).toContain(`${GRIDS.wideLeft}. "b": no pin to a corner and no box by hand, but a place in an area that ends beside or above the speaker.`);
  });

  it('name at most five elements, and a share under 1% as 1%', () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const states = Object.fromEntries(ids.map((id, index) => [id, box(60 + index * 60, 600, 50, 50)]));
    expect(faultsOf(ids.map((id) => icon(id)), states)[0]).toContain('covers "a" (100% of it), "b" (100% of it), "c" (100% of it), "d" (100% of it), "e" (100% of it) and 2 more. The place');
    expect(faultsOf([of('list', { kind: 'chip', text: 'x' })], { list: box(556, 40, 1340, 484) })[0]).toContain('"list" (1% of it)');
  });

  const word = (words: string, x: number, y: number): DrawingNode => ({ tag: 'text', attrs: { x, y, fontSize: 40 }, text: words });
  const square = (x: number, y: number, size: number, attrs = {}): DrawingNode => ({ tag: 'rect', attrs: { x, y, width: size, height: size, ...attrs } });
  const FLOOR = square(0, 0, 960);
  const END = 'in its units the place is x 24 to 293 and y 247 to 516. Aim the camera so that they stand beside or above the speaker, or out of the view, and keep what this picture is about in view. Or draw only its ground there (floor, wall, sky).';
  it.each<[string, DrawingNode[], string]>([
    ['one shape', [square(60, 300, 60)], '1 shape'],
    ['words and shapes', [word('Desk', 60, 300), square(60, 340, 40), square(160, 340, 40), word('Door', 60, 460)], 'the words "Desk", "Door" and 2 shapes'],
    ['more than three words', ['A', 'B', 'C', 'D', 'E'].map((each, index) => word(each, 60, 300 + index * 40)), 'the words "A", "B", "C" and 2 more'],
  ])('name what a drawing hides, in its own units: %s', (_name, parts, what) => {
    expect(faultsOf([drawing('room', 960, 540, [FLOOR, ...parts])], { room: box(0, 0, 1920, 1080) })).toEqual([`Picture "P1": the speaker in the bottom left corner covers ${what} of the drawing "room": ${END}`]);
  });

  it('stand right after the overlaps of the pictures', () => {
    const project = story([icon('a'), icon('b')], [{ staging: LEFT, states: { a: box(100, 600, 60, 60), b: box(110, 600, 60, 60) } }]);
    const faults = allFreeFaults(project, [{ id: 's', text: 'Words.' }]);
    const at = (words: string): number => faults.findIndex((fault) => fault.includes(words));
    expect(at('overlap by')).toBeGreaterThanOrEqual(0);
    expect(at('the speaker in the bottom left')).toBe(at('overlap by') + 1);
    expect(at('icons too small')).toBeGreaterThan(at('the speaker in the bottom left'));
  });
});

describe('the advice, followed', () => {
  const card = { content: { kind: 'panel', type: 'card', width: 340, height: 420, paper: 'dark', children: [{ id: 'icon', content: { kind: 'icon', icon: 'lucide:star', shape: 'rounded' }, box: { x: 70, y: 60, width: 200, height: 200 } }] } };
  const elements = [TITLE, star('logo'), { id: 'a', use: 'card' }, { id: 'b', use: 'card' }];
  it.each([
    ['16:9, left', DEMO_FRAME, LEFT, undefined],
    ['16:9, right', DEMO_FRAME, RIGHT, undefined],
    ['16:9, left, margin 160', DEMO_FRAME, LEFT, 160],
  ] as const)('puts a pinned logo into the header row: %s', (_name, frame, staging, margin) => {
    const areas = { ...(JSON.parse(`{${cornerGrid(staging.corner, frame)}}`) as Record<string, unknown>), ...(margin === undefined ? {} : { margin }) };
    const contents = { header: { ids: ['title'] }, main: { ids: ['a', 'b'] } };
    const { faults } = sceneOf(elements, { areas, contents, pin: { ids: ['logo'], to: staging.corner } }, staging, frame, { card });
    const row = /such as the header row: ("header": \{.+?\})\./.exec(faults.join('\n'))?.[1];
    expect(row).toBeDefined();
    expect(sceneOf(elements, { areas, contents: { ...contents, ...(JSON.parse(`{${row}}`) as Record<string, unknown>) } }, staging, frame, { card }).faults).toEqual([]);
  });

  it.each([['left', LEFT, undefined], ['right', RIGHT, undefined], ['left, margin 160', LEFT, 160]] as const)('puts a pinned logo into the cell beside the speaker in 9:16: %s', (_name, staging, margin) => {
    const written = { ...(JSON.parse(`{${cornerGrid(staging.corner, VERTICAL_FRAME)}}`) as Record<string, unknown>), ...(margin === undefined ? {} : { margin }) };
    const contents = { header: { ids: ['title'] }, main: { ids: ['a', 'b'] } };
    const { faults } = sceneOf(elements, { areas: written, contents, pin: { ids: ['logo'], to: staging.corner } }, staging, VERTICAL_FRAME, { card });
    const [, grid, entry] = /such as a cell beside the speaker: (.+), with ("extra": \{.+?\})\./.exec(faults.join('\n')) ?? [];
    const areas = { ...written, ...(JSON.parse(`{${grid}}`) as Record<string, unknown>) };
    expect(sceneOf(elements, { areas, contents: { ...contents, ...(JSON.parse(`{${entry}}`) as Record<string, unknown>) } }, staging, VERTICAL_FRAME, { card }).faults).toEqual([]);
  });

  /** A free panel over most of the picture with a mark in the corner, and the line that names the mark. */
  const board = (mark: Record<string, number>, staging: Staging, size: { width: number; height: number }, paper = { width: 1760, height: 990 }) => {
    const panelOf = { id: 'board', content: { kind: 'panel', type: 'generic', ...size, paper: 'dark', children: [{ id: 'mark', content: { kind: 'icon', icon: 'lucide:star', shape: 'circle' }, box: mark }] } };
    const { faults } = sceneOf([panelOf], { states: { board: { x: 80, y: 45, opacity: 1, ...paper } } }, staging, DEMO_FRAME);
    return faults.find((fault) => fault.includes('the speaker in the bottom'));
  };
  const HALF = { width: 880, height: 495 };
  it.each<[string, Staging, { width: number; height: number }, { width: number; height: number }]>([
    ['a panel in its own shape', LEFT, HALF, { width: 1760, height: 990 }],
    ['the other corner', RIGHT, HALF, { width: 1760, height: 990 }],
    ['a panel longer than its units', LEFT, { width: 600, height: 495 }, { width: 1760, height: 990 }],
    ['one longer in the other corner', RIGHT, { width: 600, height: 495 }, { width: 1760, height: 990 }],
    ['a panel higher than its units', LEFT, { width: 880, height: 400 }, { width: 1760, height: 990 }],
  ])('moves a part inside its panel, in the units of the panel: %s', (_name, staging, size, paper) => {
    const isLeft = staging === LEFT;
    const [width, height] = [60, 60];
    const mark = { x: isLeft ? 40 : size.width - 100, y: size.height - 100, width, height };
    const line = board(mark, staging, size, paper);
    const [, side, x, y] = /"mark" lies on "board": move it inside "board" to a box (right|left) of x (\d+) or above y (\d+) \(in the units of "board"\), or move "board"\./.exec(line ?? '') ?? [];
    expect(side).toBe(isLeft ? 'right' : 'left');
    expect(board({ ...mark, x: isLeft ? Number(x) : Number(x) - width }, staging, size, paper)).toBeUndefined();
    expect(board({ ...mark, y: Number(y) - height }, staging, size, paper)).toBeUndefined();
  });

  it('names no numbers without the units of the panel, and only the panel when it has no room', () => {
    const elementsOf = [panel('c'), text('name', 'left', { parentId: 'c' })];
    const project = story(elementsOf, [{ staging: LEFT, states: { c: box(80, 80, 1760, 920), name: box(0.05, 0.8, 0.3, 0.1) } }]);
    expect(keepClearFaults(project)[0]).toMatch(/"name" lies on "c": move it inside "c" until it is seen beside or above the speaker, or move "c"\.$/);
    const units = new Map([['c', { width: 880, height: 460 }]]);
    expect(keepClearFaults(project, undefined, { units, compact: new Map([['p1', new Set(['c'])]]) })[0]).toMatch(/"name" lies on "c", which has no room for it beside or above the speaker: move "c"\.$/);
  });
});

describe('the grids', () => {
  const card = { content: { kind: 'panel', type: 'card', width: 340, height: 420, paper: 'dark', children: [{ id: 'icon', content: { kind: 'icon', icon: 'lucide:star', shape: 'rounded' }, box: { x: 70, y: 60, width: 200, height: 200 } }] } };
  const elements = [TITLE, star('extra'), { id: 'a', use: 'card' }, { id: 'b', use: 'card' }];
  const mirrored = (template: string[]): string[] => template.map((row) => row.split(' ').reverse().join(' '));
  const wide = ['header header', 'lead main', '. main'];
  const tall = ['header header', 'main main', 'total .'];
  const named = (corner: 'bottom-left' | 'bottom-right', frame: Frame) => JSON.parse(`{${cornerGrid(corner, frame)}}`) as Record<string, unknown>;
  const GRIDS: Array<[string, Frame, Staging, Record<string, unknown>]> = [
    ['named, 16:9 left', DEMO_FRAME, LEFT, named('bottom-left', DEMO_FRAME)],
    ['named, 16:9 right', DEMO_FRAME, RIGHT, named('bottom-right', DEMO_FRAME)],
    ['named, 9:16 left', VERTICAL_FRAME, LEFT, named('bottom-left', VERTICAL_FRAME)],
    ['named, 9:16 right', VERTICAL_FRAME, RIGHT, named('bottom-right', VERTICAL_FRAME)],
    ['a cell above, left', DEMO_FRAME, LEFT, { template: wide, columns: ['30%', '1fr'], rows: ['auto', '27%', '1fr'] }],
    ['a cell above, right', DEMO_FRAME, RIGHT, { template: mirrored(wide), columns: ['1fr', '30%'], rows: ['auto', '27%', '1fr'] }],
    ['a cell beside, right', VERTICAL_FRAME, RIGHT, { template: tall, columns: ['1fr', '1fr'], rows: ['auto', '1fr', '38%'] }],
    ['a cell beside, left', VERTICAL_FRAME, LEFT, { template: mirrored(tall), columns: ['1fr', '1fr'], rows: ['auto', '1fr', '38%'] }],
  ];
  const assembled = (areas: Record<string, unknown>, staging: Staging, frame: Frame) => {
    const extra = ['lead', 'total'].find((name) => (areas.template as string[]).some((row) => row.split(' ').includes(name)));
    const contents = { header: { ids: ['title'] }, main: { ids: ['a', 'b'] }, ...(extra === undefined ? {} : { [extra]: { ids: ['extra'] } }) };
    const used = extra === undefined ? elements.filter(({ id }) => id !== 'extra') : elements;
    return sceneOf(used, { areas, contents }, staging, frame, { card });
  };

  it.each(GRIDS)('leave the speaker free with a title and two panels: %s', (_name, frame, staging, areas) => {
    expect(assembled(areas, staging, frame).faults).toEqual([]);
  });

  const cellOf = (areas: Record<string, unknown>, staging: Staging, frame: Frame, name: string) => {
    const cell = assembled(areas, staging, frame).project.story.snapshots[0]?.areas?.find((area) => area.name === name)?.box;
    if (cell === undefined) throw new Error(`no area ${name}`);
    return { left: Math.round(cell.x), top: Math.round(cell.y), right: Math.round(cell.x + cell.width), bottom: Math.round(cell.y + cell.height) };
  };
  const gridAt = (index: number): Record<string, unknown> => GRIDS[index]![3];

  it('keep the distances of the plan to the speaker', () => {
    // The speaker: x 48 to 586 from y 494, and in the other corner from x 1334.
    expect(cellOf(gridAt(4), LEFT, DEMO_FRAME, 'main')).toEqual({ left: 636, top: 230, right: 1840, bottom: 1000 });
    expect(cellOf(gridAt(4), LEFT, DEMO_FRAME, 'lead')).toEqual({ left: 80, top: 230, right: 596, bottom: 457 });
    expect(cellOf(gridAt(5), RIGHT, DEMO_FRAME, 'main')).toEqual({ left: 80, top: 230, right: 1284, bottom: 1000 });
    expect(cellOf(gridAt(5), RIGHT, DEMO_FRAME, 'lead').bottom).toBe(457);
    // The speaker: x 546 to 1032 from y 1224, and in the other corner to x 534.
    expect(cellOf(gridAt(6), RIGHT, VERTICAL_FRAME, 'main')).toEqual({ left: 80, top: 230, right: 1000, bottom: 1162 });
    expect(cellOf(gridAt(6), RIGHT, VERTICAL_FRAME, 'total')).toEqual({ left: 80, top: 1202, right: 520, bottom: 1840 });
    expect(cellOf(gridAt(7), LEFT, VERTICAL_FRAME, 'total')).toEqual({ left: 560, top: 1202, right: 1000, bottom: 1840 });
  });

  it('need more than the 25% of an aside', () => {
    const areas = { template: ['header header', '. main'], columns: ['25%', '1fr'] };
    expect(cellOf(areas, LEFT, DEMO_FRAME, 'main').left).toBe(550);
  });
});

describe('what counts as covered', () => {
  it('lets 2% of an element pass, and not more', () => {
    // 10 of its 500 of height (2%) lie in the place, less deep than 24.
    expect(faultsOf([icon('a')], { a: box(48, 4, 538, 500) })).toEqual([]);
    expect(faultsOf([icon('a')], { a: box(48, 5, 538, 500) })).toHaveLength(1);
  });

  it('does not let a large panel reach deep into the place, whatever its share', () => {
    expect(1290 * 770).toBeLessThan(0.5 * 1920 * 1080);
    expect(faultsOf([panel('c')], { c: box(550, 230, 1290, 770) })).toHaveLength(1);
    // 20 px deep over 506 px: 1% of it.
    expect(faultsOf([panel('c')], { c: box(566, 230, 1290, 770) })).toEqual([]);
    expect(KEEP_CLEAR_LIMITS).toMatchObject({ covered: 0.02, deepest: 24 });
  });

  it('takes the words of a text of one line, not its box', () => {
    const across = { t: box(80, 900, 1760, 80) };
    const isCovered = (align: 'left' | 'center' | 'right', staging: Staging): boolean => faultsOf([text('t', align)], across, staging).length > 0;
    expect([isCovered('left', LEFT), isCovered('left', RIGHT)]).toEqual([true, false]);
    expect([isCovered('right', LEFT), isCovered('right', RIGHT)]).toEqual([false, true]);
    expect([isCovered('center', LEFT), isCovered('center', RIGHT)]).toEqual([false, false]);
    // A statement, a text without a style, is drawn in the middle.
    expect(faultsOf([of('t', { kind: 'text', text: 'Source: sales' })], across)).toEqual([]);
  });

  it('takes the box of two lines and of a body', () => {
    const across = { t: box(80, 900, 1760, 80) };
    expect(faultsOf([of('t', { kind: 'text', text: 'Source', style: 'title', align: 'right', lines: 2 })], across)).toHaveLength(1);
    expect(faultsOf([of('t', { kind: 'text', text: 'Source', style: 'body', align: 'right' })], across)).toHaveLength(1);
  });

  it('takes the letters of a line in height too, not the free strips of its box', () => {
    // The place starts at y 494; the letters of a box 100 high fill its middle 60.
    expect(faultsOf([text('t')], { t: box(80, 410, 900, 100) })).toEqual([]);
    expect(faultsOf([text('t')], { t: box(80, 440, 900, 100) })).toHaveLength(1);
  });

  it('leaves out what a zoom left more than half outside the view', () => {
    // The place starts 48 from the edge: 48 of 100 outside and 4 of it inside, then 60 outside.
    expect(faultsOf([icon('a')], { a: box(-48, 600, 100, 100) })).toHaveLength(1);
    expect(faultsOf([icon('a')], { a: box(-104, 600, 200, 200) })).toEqual([]);
  });

  it('finds a footer that runs under the speaker', () => {
    const areas = { template: ['header', 'main', 'footer'], rows: ['auto', '1fr', 'auto'] };
    const source = { id: 'source', content: { kind: 'text', text: 'Source: sales', style: 'title', align: 'left' } };
    const { faults } = sceneOf([TITLE, star('a'), source], { areas, contents: { header: { ids: ['title'] }, main: { ids: ['a'] }, footer: { ids: ['source'] } } }, LEFT, DEMO_FRAME);
    expect(faults.join('\n')).toMatch(/covers "source" \(\d+% of it\)\. .+ Give that corner an empty cell/);
  });

  it('names a covered panel without its parts', () => {
    const elements = [panel('c'), icon('mark', { parentId: 'c' })];
    const [line, ...more] = faultsOf(elements, { c: box(100, 600, 400, 300), mark: box(0.1, 0.1, 0.3, 0.4) });
    expect(more).toEqual([]);
    expect(line).toContain('covers "c" (100% of it). The place');
  });

  it('lets a panel over half of the picture run on, but not its label', () => {
    const elements = [panel('c'), text('name', 'left', { parentId: 'c' })];
    const large = box(80, 80, 1760, 920);
    expect(faultsOf(elements, { c: large, name: box(0.6, 0.8, 0.3, 0.1) })).toEqual([]);
    expect(faultsOf(elements, { c: large, name: box(0.05, 0.8, 0.3, 0.1) })[0]).toContain('covers "name" (100% of it).');
  });

  it('does not take a panel for a ground because its area made it large', () => {
    const card = { id: 'card', content: { kind: 'panel', type: 'generic', width: 1760, height: 770, paper: 'dark', children: [star('mark')].map((child) => ({ ...child, box: { x: 1000, y: 100, width: 300, height: 300 } })) } };
    const at = (areas: Record<string, unknown>): string => sceneOf([TITLE, card], { areas, contents: { header: { ids: ['title'] }, main: { ids: ['card'] } } }, LEFT, DEMO_FRAME).faults.join('\n');
    expect(at({ template: 'header-main' })).toMatch(/covers "card" \(\d+% of it\)\. .+ Give that corner an empty cell/);
    expect(at({ template: ['header header', '. main'], columns: ['30%', '1fr'] })).not.toContain('the speaker in the bottom');
  });

  it('checks the words of a shape and a lane that are grounds', () => {
    const band = (label?: string): Element => of('band', { kind: 'shape', shape: 'rect', ...(label ? { label } : {}) });
    expect(faultsOf([band('Now')], { band: box(0, 600, 640, 480) })).toHaveLength(1);
    expect(faultsOf([band('Now')], { band: box(0, 0, 640, 1080) })[0]).toContain('covers the label of "band" (');
    expect(faultsOf([band()], { band: box(0, 0, 640, 1080) })).toEqual([]);
    // In the middle of the picture.
    expect(faultsOf([band('Now')], { band: box(0, 700, 1920, 380) })).toEqual([]);
    const lane = of('lane', { kind: 'lane', title: 'Warehouse' });
    expect(faultsOf([lane], { lane: box(0, 600, 1920, 400) })[0]).toContain('covers the label of "lane" (');
    expect(faultsOf([lane], { lane: box(0, 100, 1920, 900) })).toEqual([]);
  });

  it('lets a shape from edge to edge pass, and not a small one', () => {
    const shape = of('band', { kind: 'shape', shape: 'rect' });
    expect(faultsOf([shape], { band: box(0, 700, 1920, 380) })).toEqual([]);
    expect(faultsOf([shape], { band: box(0, 0, 500, 1080) })).toEqual([]);
    expect(faultsOf([shape], { band: box(100, 700, 300, 200) })).toHaveLength(1);
  });

  it('lets the backdrop and the divider of an area pass, and lines', () => {
    const elements = [of('main--area', { kind: 'plate' }), of('view--divider-1', { kind: 'shape', shape: 'rect' }), icon('a'), icon('b'), of('line', { kind: 'connector', fromId: 'a', toId: 'b' }), of('way', { kind: 'path', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }] })];
    const states = { 'main--area': box(100, 600, 400, 300), 'view--divider-1': box(300, 500, 4, 500), a: box(700, 900, 120, 120), b: box(300, 200, 120, 120), line: box(0, 0, 0, 0, { draw: 1 }), way: box(100, 600, 300, 300, { draw: 1 }) };
    expect(faultsOf(elements, states)).toEqual([]);
    // A part of a panel that the model named "area" is no backdrop.
    expect(faultsOf([panel('c'), of('c--area', { kind: 'plate' }, { parentId: 'c' })], { c: box(80, 80, 1760, 920), 'c--area': box(0.05, 0.6, 0.2, 0.2) })).toHaveLength(1);
  });

  it('names the empty slots of a leaf once, by the name of the leaf', () => {
    const slot = (index: number): Element => of(`shelf--slot-${index}`, { kind: 'shape', shape: 'rect' });
    const areas = [{ name: 'main', role: 'main' as const, level: 1 as const, box: box(0, 230, 700, 770), ids: [] }];
    const [line] = keepClearFaults(story([slot(1), slot(2)], [{ staging: LEFT, areas, states: { 'shelf--slot-1': box(100, 600, 100, 100), 'shelf--slot-2': box(540, 600, 100, 100) } }]));
    expect(line).toContain('covers the empty slots of the area "shelf" (100% of one). The place');
    expect(line).toContain('Give that corner an empty cell');
  });
});

describe('a drawing that fills the picture', () => {
  const faultsWith = (...parts: DrawingNode[]): string[] => faultsOf([drawing('room', 1920, 1080, [rect(0, 0, 1920, 1080), ...parts])], { room: box(0, 0, 1920, 1080) });
  const rect = (x: number, y: number, width: number, height: number, attrs: DrawingNode['attrs'] = {}): DrawingNode => ({ tag: 'rect', attrs: { x, y, width, height, ...attrs } });

  it('may have its ground under the speaker', () => {
    const grid = Array.from({ length: 10 }, (_, index) => `M0 ${index * 120}H1920`).join('');
    expect(faultsWith(rect(0, 0, 1920, 1080), { tag: 'path', attrs: { d: grid, stroke: '#cccccc', strokeWidth: 2, fill: 'none' } })).toEqual([]);
  });

  it('has no words there, and no shape that is mostly hidden', () => {
    expect(faultsWith({ tag: 'text', attrs: { x: 100, y: 700, fontSize: 40 }, text: 'Door' })[0]).toContain('covers the words "Door" of the drawing "room"');
    // The place ends at x 586: 60% and 40% of a shape 200 wide.
    expect(faultsWith(rect(466, 600, 200, 200))[0]).toContain('covers 1 shape of the drawing "room"');
    expect(faultsWith(rect(506, 600, 200, 200))).toEqual([]);
  });

  it('may have lines, faint texture and parts whose place cannot be told there', () => {
    expect(faultsWith(rect(100, 600, 300, 16))).toEqual([]);
    expect(faultsWith(rect(100, 600, 200, 200, { opacity: 0.2 }))).toEqual([]);
    expect(faultsWith({ tag: 'g', attrs: { opacity: 0.2 }, children: [rect(100, 600, 200, 200)] })).toEqual([]);
    expect(faultsWith({ tag: 'g', attrs: { opacity: 0.8 }, children: [rect(100, 600, 200, 200)] })).toHaveLength(1);
    expect(faultsWith(rect(100, 600, 200, 200, { transform: 'rotate(10)' }))).toEqual([]);
    expect(faultsWith(rect(100, 600, 200, 200, { fill: 'none' }))).toEqual([]);
  });

  it('has no ground there without a filled part over most of the place: then all it paints there counts', () => {
    const whole = (...parts: DrawingNode[]): string[] => faultsOf([drawing('room', 1920, 1080, parts)], { room: box(0, 0, 1920, 1080) });
    const covered = /covers "room" \(14% of it\)\. .+ Aim the camera so that they stand beside or above the speaker, or out of the view, and keep what this picture is about in view\. Or write their boxes/;
    const line: DrawingNode = { tag: 'polyline', attrs: { points: '100,900 600,700 1800,300', stroke: '#38bdf8', strokeWidth: 8, fill: 'none' } };
    expect(whole(line)[0]).toMatch(covered);
    // 25 and 20 px in from the right edge of the place, x 586 (a part's box is 2 px larger on every side).
    expect(whole(rect(563, 600, 400, 200))[0]).toMatch(covered);
    expect(whole(rect(568, 600, 400, 200))).toEqual([]);
    expect(whole({ tag: 'text', attrs: { x: 100, y: 700, fontSize: 20 }, text: 'May' })[0]).toMatch(covered);
    // Nothing painted there: things beside, a thin axis, a faint shape, the outline of a frame around the place.
    expect(whole(rect(700, 600, 400, 200), rect(20, 1000, 1800, 4), rect(100, 600, 200, 200, { opacity: 0.2 }), rect(10, 10, 1900, 1060, { fill: 'none', stroke: '#ffffff', strokeWidth: 4 }))).toEqual([]);
    // A filled part over 45% of the place is no ground, one over 55% is.
    expect(whole(rect(0, 0, 290, 1080))[0]).toMatch(covered);
    expect(whole(rect(0, 0, 344, 1080))).toEqual([]);
  });

  describe('with a floor or a ground line and no wall', () => {
    const subject = rect(760, 300, 460, 500);
    const whole = (parts: DrawingNode[], staging: Staging = LEFT): string[] => faultsOf([drawing('room', 1920, 1080, parts)], { room: box(0, 0, 1920, 1080) }, staging);

    it.each([770, 850, 900, 1000])('passes with a floor from y %i', (y) => {
      expect(whole([rect(0, y, 1920, 1080 - y), subject])).toEqual([]);
      expect(whole([rect(0, y, 1920, 1080 - y), subject], RIGHT)).toEqual([]);
    });

    it('passes with a floor that stops short of the edges, and not with one that ends in the place', () => {
      for (const staging of [LEFT, RIGHT]) {
        expect(whole([rect(40, 900, 1840, 180), subject], staging)).toEqual([]);
        expect(whole([rect(100, 900, 1720, 180), subject], staging)).toHaveLength(1);
      }
    });

    it.each([6, 20, 40])('passes with a ground line of %i', (strokeWidth) => {
      const line = (attrs: DrawingNode['attrs']): DrawingNode => ({ tag: 'line', attrs: { stroke: '#94a3b8', strokeWidth, ...attrs } });
      expect(whole([line({ x1: 0, y1: 880, x2: 1920, y2: 880 }), subject])).toEqual([]);
      // One that ends under the speaker, or is as high as a curve, is content.
      if (strokeWidth === 20) expect(whole([line({ x1: 300, y1: 880, x2: 1920, y2: 880 }), subject])).toHaveLength(1);
      if (strokeWidth === 20) expect(whole([line({ x1: 0, y1: 880, x2: 1920, y2: 780 }), subject])).toHaveLength(1);
    });

    it('passes with bands of a wall and a floor that meet in the place, in both shapes', () => {
      expect(whole([rect(0, 0, 1920, 740), rect(0, 740, 1920, 40), rect(0, 780, 1920, 300), subject])).toEqual([]);
      const tall = drawing('room', 1080, 1920, [rect(0, 0, 1080, 1500), rect(0, 1500, 1080, 60), rect(0, 1560, 1080, 360), rect(300, 400, 460, 500)]);
      for (const staging of [LEFT, RIGHT]) expect(keepClearFaults(story([tall], [{ staging, states: { room: box(0, 0, 1080, 1920) } }], VERTICAL_FRAME))).toEqual([]);
    });

    it('still finds a thing that stands on the floor there', () => {
      expect(whole([rect(0, 900, 1920, 180), subject, rect(200, 700, 200, 200)])[0]).toContain('covers "room" (14% of it)');
    });
  });

  it('is content in an area that reaches under the speaker, however large', () => {
    const chart = { id: 'chart', content: { kind: 'drawing', width: 1760, height: 770, parts: [{ tag: 'polyline', attrs: { points: '60,700 500,520 1000,420 1700,80', stroke: '#38bdf8', strokeWidth: 8, fill: 'none' } }] } };
    const { faults } = sceneOf([TITLE, chart], { areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['chart'] } } }, LEFT, DEMO_FRAME);
    expect(faults).toContainEqual(expect.stringMatching(/covers "chart" \(\d+% of it\)\. .+ Give that corner an empty cell/));
    const followed = sceneOf([TITLE, chart], { areas: { template: ['header header', '. main'], columns: ['30%', '1fr'] }, contents: { header: { ids: ['title'] }, main: { ids: ['chart'] } } }, LEFT, DEMO_FRAME);
    expect(followed.faults.join('\n')).not.toContain('the speaker in the bottom');
  });

  it('keeps its subject when a camera looks around in it', () => {
    const house = (x: number): DrawingNode => rect(x, 640, 300, 300);
    const land = drawing('land', 4000, 1080, [rect(0, 0, 4000, 1080), house(1200), house(2100)]);
    const picture = (x: number): Partial<Snapshot> => ({ staging: LEFT, camera: { x, y: 0, width: 1920, height: 1080 }, states: { land: box(0, 0, 4000, 1080) } });
    // The house at x 1200 is free in the first picture: nothing is lost under the speaker of the second.
    expect(keepClearFaults(story([land], [picture(0), picture(1000)]))).toEqual([]);
    // No picture shows it free: under the speaker, then out of the view.
    const [line, ...more] = keepClearFaults(story([land], [picture(1000), picture(1500)]));
    expect(more).toEqual([]);
    expect(line).toBe('Picture "P1": the speaker in the bottom left corner covers 1 shape of the drawing "land": in its units the place is x 1048 to 1586 and y 494 to 1032. Aim the camera so that they stand beside or above the speaker, or out of the view, and keep what this picture is about in view. Keep them in the drawing: other pictures show it from elsewhere.');
    // Followed: the camera is aimed so that the house stands beside the speaker.
    expect(keepClearFaults(story([land], [picture(580), picture(1500)]))).toEqual([]);
  });

  it.each<{ spacing: number; staging: Staging & { kind: 'over' } }>([500, 800, 1150].flatMap((spacing) => [LEFT, RIGHT].map((staging) => ({ spacing, staging }))))('may leave its neighbours under the speaker when a camera goes from station to station, $spacing apart, $staging.corner', ({ spacing, staging }) => {
    const middle = staging === LEFT ? 1265 : 655;
    const stations = [0, 1, 2, 3].map((index) => 2000 + index * spacing);
    const parts = (ground: DrawingNode): DrawingNode[] => [ground, ...stations.flatMap((x): DrawingNode[] => [rect(x - 150, 560, 300, 300), { tag: 'text', attrs: { x: x - 80, y: 720, fontSize: 50 }, text: 'Order' }])];
    const tour = stations.map((x): Partial<Snapshot> => ({ staging, camera: { x: x - middle, y: 0, width: 1920, height: 1080 }, states: { land: box(0, 0, 8000, 1080) } }));
    for (const ground of [rect(0, 0, 8000, 1080), rect(0, 900, 8000, 180)]) expect(keepClearFaults(story([drawing('land', 8000, 1080, parts(ground))], tour))).toEqual([]);
    // Without the first picture its station is shown nowhere free, and it lies under the speaker of the second, 800 or 1150 on.
    const isLost = spacing > 500 && staging === LEFT;
    expect(keepClearFaults(story([drawing('land', 8000, 1080, parts(rect(0, 0, 8000, 1080)))], tour.slice(1)))).toHaveLength(isLost ? 1 : 0);
  });

  it.each([LEFT, RIGHT])('is not shown free by an overview before a zoom, $corner', (staging) => {
    const x = staging === LEFT ? 1700 : 2950;
    const states = { land: box(0, 0, 3840, 2160) };
    const label: DrawingNode = { tag: 'text', attrs: { x: x + 100, y: 1200, fontSize: 60 }, text: 'Order' };
    const zoomTo = (parts: DrawingNode[], width: number, whole: Partial<Snapshot> = {}): string[] => keepClearFaults(story([drawing('land', 3840, 2160, [rect(0, 0, 3840, 2160), ...parts])], [{ camera: { x: 0, y: 0, width: 3840, height: 2160 }, states, ...whole }, { staging, states, camera: { x: 1600, y: 380, width, height: (width * 9) / 16 } }]));
    expect(zoomTo([rect(x, 900, 500, 500)], 1920)[0]).toContain('covers 1 shape of the drawing "land"');
    expect(zoomTo([label], 1920)[0]).toContain('covers the words "Order" of the drawing "land"');
    // The same view without a speaker shows both free.
    expect(zoomTo([rect(x, 900, 500, 500), label], 1920, { camera: { x: 1600, y: 380, width: 1920, height: 1080 } })).toEqual([]);
    // A line chart without a ground, zoomed to 960.
    const chart = drawing('land', 1920, 1080, [{ tag: 'polyline', attrs: { points: '0,1000 700,700 1200,600 1920,100', stroke: '#38bdf8', strokeWidth: 8, fill: 'none' } }]);
    const at = { land: box(0, 0, 1920, 1080) };
    expect(keepClearFaults(story([chart], [{ states: at }, { staging, states: at, camera: { x: 480, y: 350, width: 960, height: 540 } }]))).toHaveLength(1);
  });

  it('checks words in a drawing like its shapes, and a chart seen whole', () => {
    const shown = { states: { room: box(0, 0, 1920, 1080) } };
    const words = drawing('room', 1920, 1080, [rect(0, 0, 1920, 1080), { tag: 'text', attrs: { x: 100, y: 700, fontSize: 40 }, text: 'Door' }]);
    expect(keepClearFaults(story([words], [shown, { ...shown, staging: LEFT }]))).toEqual([]);
    expect(keepClearFaults(story([words], [{ ...shown, staging: LEFT }]))[0]).toContain('covers the words "Door"');
    const chart = drawing('room', 1920, 1080, [{ tag: 'polyline', attrs: { points: '100,900 600,700 1800,300', stroke: '#38bdf8', strokeWidth: 8, fill: 'none' } }]);
    expect(keepClearFaults(story([chart], [shown, { ...shown, staging: LEFT }]))).toHaveLength(1);
    const desk = drawing('room', 1920, 1080, [rect(0, 0, 1920, 1080), rect(100, 600, 200, 200)]);
    expect(keepClearFaults(story([desk], [shown, { ...shown, staging: LEFT }]))).toEqual([]);
  });

  it('has one line for the pictures that hide the same', () => {
    const room = drawing('room', 1920, 1080, [rect(0, 0, 1920, 1080), rect(100, 600, 200, 200)]);
    const same = { staging: LEFT, states: { room: box(0, 0, 1920, 1080), a: box(900, 200, 200, 200) } };
    const project = story([room, icon('a')], [same, { ...same, states: { ...same.states, a: box(100, 550, 200, 200) } }, same, same, same]);
    const lines = keepClearFaults(project);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^Pictures "P1", "P2", "P3" and 2 more: the speaker in the bottom left corner covers 1 shape of the drawing "room"/);
    expect(lines[0]).toContain('Or draw only its ground there');
    expect(lines[1]).toMatch(/^Picture "P2": .+ covers "a"/);
  });

  it('is judged by its parts above 40% of the picture, and by its box below', () => {
    const covers = (share: number): string[] => {
      const [width, height] = [1920 * Math.sqrt(share), 1080 * Math.sqrt(share)];
      return faultsOf([drawing('room', 1920, 1080, [rect(0, 0, 1920, 1080)])], { room: box(100, 1060 - height, width, height) });
    };
    expect(covers(0.41)).toEqual([]);
    expect(covers(0.39)[0]).toContain('covers "room" (');
  });

  it('is judged where it is drawn, without the empty strips of its box', () => {
    // A square drawing in a wide box stands in its middle, x 420 to 1500, or beside the speaker when the box is low.
    const square = drawing('room', 100, 100, [{ tag: 'circle', attrs: { cx: 50, cy: 50, r: 40 } }]);
    expect(faultsOf([square], { room: box(0, 600, 1920, 400) })).toEqual([]);
    expect(faultsOf([square], { room: box(0, 600, 700, 400) })[0]).toContain('covers "room" (');
    // Its units follow the drawn box: 10.8 px each, from x 420.
    expect(faultsOf([drawing('room', 100, 100, [rect(-60, 0, 200, 100), { tag: 'text', attrs: { x: 2, y: 80, fontSize: 5 }, text: 'Door' }])], { room: box(0, 0, 1920, 1080) })[0]).toContain('in its units the place is x -34 to 15 and y 46 to 96.');
  });
});

describe('the pictures at rest', () => {
  const under = box(100, 600, 200, 200);
  const elsewhere = box(900, 300, 200, 200);

  it('are not the pictures that only a move passes, nor the moves', () => {
    const project = story([icon('a')], [{ staging: LEFT, states: { a: elsewhere } }, { staging: LEFT, states: { a: box(100, 100, 200, 200) } }]);
    const via: Snapshot = { id: 'via', title: 'Via', kind: 'interim', staging: LEFT, states: { a: under } };
    expect(keepClearFaults({ ...project, story: { ...project.story, snapshots: [...project.story.snapshots, via] } })).toEqual([]);
    // The same picture as a step that a beat holds.
    const held = story([icon('a')], [{ staging: LEFT, states: { a: elsewhere } }, { ...via }]);
    expect(keepClearFaults(held)).toEqual([expect.stringContaining('Picture "Via": the speaker in the bottom left corner covers "a"')]);
  });

  it('show an element from half of its opacity', () => {
    expect(faultsOf([icon('a')], { a: { ...under, opacity: 0.4 } })).toEqual([]);
    expect(faultsOf([icon('a')], { a: { ...under, opacity: 0.5 } })).toHaveLength(1);
  });

  it('name an element that a reveal brings once', () => {
    const elements = ['a', 'b'].map((id) => star(id));
    const { project } = assembleFreeScene(
      {
        elements,
        snapshots: [{ id: 'p1', title: 'P1', staging: LEFT, states: { a: under, b: box(320, 600, 200, 200) }, reveal: { steps: [['a'], ['b']] } }],
        beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2'] }],
        transitions: [],
      },
      ['One.', 'Two.'].map((words, index) => ({ id: `s${index + 1}`, text: words })),
      'reveal',
    );
    expect(project?.story.snapshots.length).toBe(2);
    expect(keepClearFaults(project!)).toEqual([expect.stringContaining('covers "a" (100% of it), "b" (100% of it).')]);
  });

  it('name what only a step shows under the speaker', () => {
    const steps = story([icon('a'), icon('b')], [{ id: 'p1--step-1', kind: 'interim', staging: LEFT, states: { a: under, b: box(320, 600, 200, 200) } }, { id: 'p1', staging: LEFT, states: { a: under, b: elsewhere } }]);
    const lines = keepClearFaults(steps);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('covers "a" (100% of it). The place');
    expect(lines[1]).toContain('covers "b" (100% of it). The place');
  });

  it('are checked once, however many beats show them', () => {
    const project = story([icon('a')], [{ staging: LEFT, states: { a: under } }]);
    const beats = [1, 2].map((index) => ({ id: `b${index}`, snapshotId: 'p1', speechSegmentId: 's' }));
    expect(keepClearFaults({ ...project, story: { ...project.story, scenes: { main: { id: 'main', beats } } } })).toHaveLength(1);
  });

  it.each<[string, Staging | undefined]>([['no layout', undefined], ['content', { kind: 'content' }], ['beside', { kind: 'beside', side: 'left' }], ['stacked', { kind: 'stacked', speaker: 'bottom' }], ['speaker', { kind: 'speaker' }]])('have no place to keep clear in %s', (_name, staging) => {
    expect(keepClearFaults(story([icon('a')], [{ ...(staging ? { staging } : {}), states: { a: under } }]))).toEqual([]);
  });
});
