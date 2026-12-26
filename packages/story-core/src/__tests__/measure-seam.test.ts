import { describe, expect, it } from 'vitest';
import { compactChildren, compactSize } from '../areas/compact';
import { loneTextBox } from '../areas/leaf-fit';
import { contentNeeds } from '../areas/needs';
import { resolvePicture, type PictureContext } from '../areas/picture';
import type { AreaRole } from '../areas/types';
import { arranged } from '../free/arrange';
import { assembleFreeProject, freeSegments } from '../free/assemble';
import { designFaults } from '../free/design-faults';
import { freeFaults } from '../free/faults';
import { expandFreeScene } from '../free/helpers';
import { textOverlapFaults } from '../free/still-faults';
import { assembleFreeStory, type FreeStoryOptions } from '../free/story';
import { estimateMeasurer, type Measuring } from '../measure';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type ElementState, type Project } from '../types';
import { kindSpec } from '../kinds';
import { naturalSize, textSize, textWidth } from '../verbs/children';
import { recordingMeasurer, scaledMeasurer } from './measurer-helpers';

type Json = Record<string, unknown>;
type Box = { x: number; y: number; width: number; height: number };

const text = (id: string, words: string, lines?: 2): Element => ({ id, content: { kind: 'text', text: words, ...(lines ? { lines } : {}) } });
const scaled = (factor: number): Measuring => ({ measurer: scaledMeasurer(factor), font: 'inter' });

/** Two ways that must give the estimate's numbers: no measuring, and the estimate scaled by 1. */
const WAYS: ReadonlyArray<[string, Measuring | undefined]> = [
  ['estimate', undefined],
  ['scaled 1', scaled(1)],
];

describe('contentNeeds', () => {
  const TITLE = 'Quarterly review';
  const LONG = 'A title long enough for two lines';
  const elements = [text('title', TITLE), text('long', LONG, 2)];
  const roles = new Map<string, AreaRole>([['header', 'header']]);
  const needs = (id: string, measuring?: Measuring) =>
    contentNeeds({ contents: { header: { ids: [id] } }, roles, elements, sizes: new Map(), unit: 1, ...(measuring ? { measuring } : {}) })('header', 'width');

  it.each(WAYS)('a header text needs its estimated width with %s', (_, measuring) => {
    expect(needs('title', measuring)).toBe(textWidth(TITLE, 110));
  });

  it('a header text needs twice the width under a measurer twice as wide', () => {
    expect(needs('title', scaled(2))).toBe(2 * textWidth(TITLE, 110));
  });

  it('a two-line text needs twice the width of its wider line', () => {
    expect(needs('long', undefined)).toBe(textSize(LONG, 110, 2).width);
    expect(needs('long', scaled(2))).toBe(2 * textSize(LONG, 110, 2).width);
  });
});

/** A `nav` in an auto column beside `main`: the nav grows with its words. */
const NAV_MAIN: Json = { id: 'p', areas: { template: ['nav main'], columns: ['auto', '1fr'] }, contents: { nav: { ids: ['label'] }, main: { ids: ['note'] } } };
const NAV_ELEMENTS = [text('label', 'Revenue'), text('note', 'Margin')];

const navBox = (measuring?: Measuring): Box | undefined => {
  const context: PictureContext = { elements: NAV_ELEMENTS, sizes: new Map(), frame: DEMO_FRAME, ...(measuring ? { measuring } : {}) };
  const picture = resolvePicture(NAV_MAIN, context);
  expect(picture?.faults).toEqual([]);
  return picture?.stored.find((area) => area.name === 'nav')?.box;
};

describe('resolvePicture: auto tracks', () => {
  it('stores the same nav under a measurer equal to the estimate', () => {
    expect(navBox(scaled(1))).toEqual(navBox());
  });

  it('widens the auto column under a wider measurer', () => {
    expect(navBox(scaled(2))?.width).toBeGreaterThan(navBox()?.width ?? Infinity);
  });

  it('measures in the font it is given', () => {
    const { measurer, styles } = recordingMeasurer();
    resolvePicture(NAV_MAIN, { elements: NAV_ELEMENTS, sizes: new Map(), frame: DEMO_FRAME, measuring: { measurer, font: 'lora' } });
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.every((style) => style.font === 'lora')).toBe(true);
  });
});

describe('loneTextBox', () => {
  const element = text('t', 'Support requests answered over the year');
  const area = { x: 0, y: 0, width: 600, height: 300 };
  const heightOf = (measuring?: Measuring) => loneTextBox(element, area, 'header', 1, 1, false, measuring)?.height ?? NaN;

  it.each(WAYS)('gives the estimate box with %s', (_, measuring) => {
    expect(heightOf(measuring)).toBe(heightOf());
  });

  it('shrinks a width-bound line under a measurer twice as wide down to the header\'s floor (TM P6.4)', () => {
    const wide = { x: 0, y: 0, width: 1200, height: 300 };
    const wideHeight = (measuring?: Measuring) => loneTextBox(element, wide, 'header', 1, 1, false, measuring)?.height ?? NaN;
    expect(wideHeight()).toBeGreaterThan(80);
    expect(wideHeight()).toBeLessThan(110);
    // Before TM P6.4: half of the estimate's line (51.03).
    expect(wideHeight(scaled(2))).toBe(80);
    // Before TM P6.4: 51.03 (600 wide), below the floor.
    expect(heightOf()).toBe(80);
  });
});

describe('arranged and naturalSize', () => {
  const WORDS = 'A statement of some length';
  const statement = text('t', WORDS);
  const spec = { ids: ['t'], layout: 'center' as const, area: { x: 0, y: 0, width: 4000, height: 200 } };
  const boxOf = (measuring?: Measuring) => arranged({}, [spec], [statement], undefined, new Map(), measuring).t;

  it.each(WAYS)('places the statement as the estimate does with %s', (_, measuring) => {
    expect(boxOf(measuring)).toEqual(boxOf());
  });

  it('gives the statement a wider box, as high, under a wider measurer', () => {
    expect(boxOf(scaled(2))?.width).toBeGreaterThan(boxOf()?.width ?? Infinity);
    expect(boxOf(scaled(2))?.height).toBeCloseTo(200, 6);
    expect(boxOf()?.height).toBeCloseTo(200, 6);
  });

  it('measures a statement natural size with the measurer', () => {
    const base = kindSpec('text').baseSize;
    expect(naturalSize(statement, [statement], scaled(2))).toEqual({ width: Math.max(base.width, 2 * textWidth(WORDS, base.height)), height: base.height });
  });

  it('measures composites with the measurer since P5.5 (the estimate unchanged)', () => {
    const group: Element = { id: 'g', content: { kind: 'group', titleId: 'g-title', layout: 'column' } };
    const title: Element = { id: 'g-title', parentId: 'g', content: { kind: 'text', text: WORDS } };
    const child: Element = { id: 'g-note', parentId: 'g', content: { kind: 'text', text: WORDS } };
    const elements = [group, title, child];
    expect(naturalSize(group, elements, scaled(1))).toEqual(naturalSize(group, elements));
    expect(naturalSize(group, elements, scaled(2)).width).toBeGreaterThan(naturalSize(group, elements).width);
  });
});

describe('resolvePicture: corner pins', () => {
  const PINNED: Json = {
    id: 'p',
    areas: { template: ['header', 'main'], rows: ['auto', '1fr'] },
    contents: { header: { ids: ['title'] } },
    pin: { ids: ['note'], to: 'bottom-right' },
  };
  // Words wider than the statement's base width, so the natural size follows them.
  const elements = [text('title', 'Quarterly review'), text('note', 'Margin of the whole year')];
  const pinBox = (measuring?: Measuring): Box | undefined => {
    const picture = resolvePicture(PINNED, { elements, sizes: new Map(), frame: DEMO_FRAME, ...(measuring ? { measuring } : {}) });
    expect(picture?.faults).toEqual([]);
    return picture?.boxes().note;
  };

  it('keeps a pin 110 high and widens it under a wider measurer', () => {
    expect(pinBox()?.height).toBeCloseTo(110, 6);
    expect(pinBox(scaled(2))?.height).toBeCloseTo(110, 6);
    expect(pinBox(scaled(1))).toEqual(pinBox());
    expect(pinBox(scaled(2))?.width).toBeGreaterThan(pinBox()?.width ?? Infinity);
  });
});

describe('compactSize and compactChildren', () => {
  const panel: Element = { id: 'panel', content: { kind: 'plate' } };
  const icon: Element = { id: 'panel-icon', parentId: 'panel', content: { kind: 'icon', icon: 'lucide:warehouse' } };
  const label: Element = { id: 'panel-label', parentId: 'panel', content: { kind: 'text', text: 'Warehouse' } };
  const elements = [panel, icon, label];

  it.each(WAYS)('gives the estimate size with %s', (_, measuring) => {
    expect(compactSize(panel, elements, measuring)).toEqual(compactSize(panel, elements));
  });

  it('widens the label under a wider measurer', () => {
    const estimate = compactSize(panel, elements)?.size;
    const wider = compactSize(panel, elements, scaled(2))?.size;
    const words = (estimate?.width ?? NaN) - 126;
    expect(wider?.width).toBeCloseTo(126 + 2 * words, 6);
    expect(wider?.height).toBe(110);
    expect(estimate?.height).toBe(110);
  });

  it('measures a body label as before the measurer: at the font of its 66-high box (lead decision)', () => {
    const body: Element = { ...label, content: { kind: 'text', text: 'Warehouse', style: 'body' } };
    // `compactSize` at 162c0ca: `lineEms(text) * textFont(66) * 1.08`, whatever the text's style.
    expect(compactSize(panel, [panel, icon, body])?.size).toEqual({ width: 329.8608, height: 110 });
    expect(compactSize(panel, [panel, icon, body], scaled(1))?.size).toEqual({ width: 329.8608, height: 110 });
  });

  it('places the label with the wider share', () => {
    const share = (measuring?: Measuring) => compactChildren(new Set(['panel']), elements, measuring).places.get('panel-label')?.width ?? NaN;
    expect(share(scaled(1))).toBe(share());
    expect(share(scaled(2))).toBeGreaterThan(share());
  });
});

describe('expandFreeScene', () => {
  const scene = (snapshot: Json, elements: Json[]): Json => ({
    title: 'Seam',
    mode: 'free',
    elements,
    snapshots: [{ title: String(snapshot.id), kind: 'key', states: {}, ...snapshot }],
    beats: [{ id: 'b1', snapshotId: snapshot.id, speechSegmentId: 's1' }],
    transitions: [],
  });
  const stateOf = (written: Json, id: string, measuring?: Measuring): Box | undefined => {
    const result = expandFreeScene(written, measuring ? { measuring } : {});
    expect(result.faults).toEqual([]);
    const [snapshot] = (result.scene.snapshots as Json[]) ?? [];
    return (snapshot?.states as Record<string, Box> | undefined)?.[id];
  };

  it('arranges a statement wider under a wider measurer', () => {
    const written = scene({ id: 'p1', arrange: { ids: ['t'], layout: 'center', area: { x: 0, y: 0, width: 4000, height: 200 } } }, [{ id: 't', content: { kind: 'text', text: 'A statement of some length' } }]);
    expect(stateOf(written, 't', scaled(1))).toEqual(stateOf(written, 't'));
    expect(stateOf(written, 't', scaled(2))?.width).toBeGreaterThan(stateOf(written, 't')?.width ?? Infinity);
  });

  it('stores a wider nav under a wider measurer', () => {
    const written = scene(NAV_MAIN, NAV_ELEMENTS as unknown as Json[]);
    const nav = (measuring?: Measuring): Box | undefined => {
      const result = expandFreeScene(written, measuring ? { measuring } : {});
      expect(result.faults).toEqual([]);
      const [snapshot] = (result.scene.snapshots as Json[]) ?? [];
      return (snapshot?.areas as Array<{ name: string; box: Box }> | undefined)?.find((area) => area.name === 'nav')?.box;
    };
    expect(nav(scaled(1))).toEqual(nav());
    expect(nav(scaled(2))?.width).toBeGreaterThan(nav()?.width ?? Infinity);
  });

  it('the estimate passed in gives the same scene as none', () => {
    const written = scene(NAV_MAIN, NAV_ELEMENTS as unknown as Json[]);
    expect(expandFreeScene(written, { measuring: { measurer: estimateMeasurer, font: 'inter' } })).toEqual(expandFreeScene(written));
  });
});

const box = (x: number, y: number, width: number, height: number): ElementState => ({ x, y, width, height, opacity: 1 });

/** One key picture of the given elements, assembled as `free-design-faults.test.ts` builds its projects. */
function designProject(elements: Json[], states: Record<string, ElementState>): Project {
  const answer = {
    elements,
    snapshots: [{ id: 'p1', title: 'P1', kind: 'key', camera: { x: 0, y: 0, width: 1920, height: 1080 }, states }],
    scenes: [{ id: 'main', title: 'Main', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
    transitions: [],
  };
  const result = assembleFreeProject(answer, freeSegments('Line number 1.'), 'design-test');
  if (!result.ok) throw new Error(result.faults.join('; '));
  return result.project;
}

const TITLE_600 = designProject([{ id: 'title', content: { kind: 'text', text: 'Weekend cleanup', style: 'title' } }], { title: box(160, 100, 600, 100) });
const isCut = (faults: readonly string[]): boolean => faults.some((fault) => fault.includes('text cut off with "…": "title"'));

describe('designFaults', () => {
  it.each([
    ['estimate', estimateMeasurer],
    ['scaled 1', scaledMeasurer(1)],
  ])('finds no cut title with %s', (_, measurer) => {
    expect(isCut(designFaults(TITLE_600, new Map(), measurer))).toBe(false);
  });

  it('finds the title cut under a measurer twice as wide', () => {
    expect(isCut(designFaults(TITLE_600, new Map(), scaledMeasurer(2)))).toBe(true);
  });

  it("measures in the project's font, Inter without a theme", () => {
    const lora = recordingMeasurer();
    designFaults({ ...TITLE_600, theme: { palette: {}, font: 'lora' } }, new Map(), lora.measurer);
    expect(lora.styles.length).toBeGreaterThan(0);
    expect(lora.styles.every((style) => style.font === 'lora')).toBe(true);
    const inter = recordingMeasurer();
    designFaults({ ...TITLE_600, theme: undefined }, new Map(), inter.measurer);
    expect(inter.styles.length).toBeGreaterThan(0);
    expect(inter.styles.every((style) => style.font === 'inter')).toBe(true);
  });

  it('gives a picture with a body text the faults it had before the measurer (lead decision)', () => {
    const project = designProject(
      [
        { id: 'title', content: { kind: 'text', text: 'Weekend cleanup', style: 'title' } },
        { id: 'note', content: { kind: 'text', text: 'Weekend cleanup of the whole street', style: 'body' } },
      ],
      { title: box(160, 100, 600, 100), note: box(160, 400, 300, 100) },
    );
    // `designFaults` at 162c0ca on the same project: a body text is never measured for a cut.
    const before = [
      'Picture "P1": what is seen covers only 12% of the frame. Unless the emptiness is the point, make the leading thing larger or bring the camera closer.',
      'Picture "P1": the bottom 54% of the frame is empty. Move things down or make them larger.',
    ];
    expect(designFaults(project)).toEqual(before);
    expect(designFaults(project, new Map(), scaledMeasurer(1))).toEqual(before);
    expect(designFaults(project, new Map(), scaledMeasurer(2)).join(' ')).not.toContain('"note"');
  });
});

describe('textOverlapFaults', () => {
  const lane: Element = { id: 'hall', content: { kind: 'lane', title: 'Ground floor' } };
  const door: Element = { id: 'door', content: { kind: 'text', text: 'Door', style: 'body', align: 'left' } };
  const project: Project = {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: [lane, door],
      snapshots: [{ id: 'p1', title: 'Step', states: { hall: box(100, 700, 1800, 500), door: box(1000, 740, 240, 110) } }],
      sceneIds: ['sc'],
      scenes: { sc: { id: 'sc', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };

  it("finds no overlap with the estimate's lane title", () => {
    expect(textOverlapFaults(project)).toEqual([]);
    expect(textOverlapFaults(project, scaledMeasurer(1))).toEqual([]);
  });

  it('finds the lane title on the text under a measurer ten times as wide', () => {
    expect(textOverlapFaults(project, scaledMeasurer(10))).toEqual(['Picture "Step": texts overlap: "hall" and "door".']);
  });
});

describe('freeFaults', () => {
  it('passes its measurer on to the design checks', () => {
    const segments = [{ id: 's1', text: 'Line number 1.' }];
    expect(isCut(freeFaults(TITLE_600, segments))).toBe(false);
    expect(isCut(freeFaults(TITLE_600, segments, new Set(), new Map(), scaledMeasurer(2)))).toBe(true);
  });
});

describe('assembleFreeStory', () => {
  const segments = [
    { id: 's1', text: 'This is the plan.' },
    { id: 's2', text: 'Three teams carry it.' },
    { id: 's3', text: 'And one more joins.' },
  ];
  const icon = (id: string, name: string): Json => ({ id, content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });
  const picture = (id: string, extra: Json): Json => ({ id, title: id, kind: 'key', states: {}, ...extra });
  const HEADER_MAIN = { template: 'header-main' };
  /** The answer of `free-story.test.ts`, with a longer title. */
  const answer: Json = {
    elements: [{ id: 'title', content: { kind: 'text', text: 'The whole plan for the spring of next year, step by step' } }, icon('a', 'star'), icon('b', 'users'), icon('c', 'rocket'), icon('d', 'flag')],
    snapshots: [picture('p1', { areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['a'] } } }), picture('p2', { areas: HEADER_MAIN, contents: { main: { ids: ['b'] } } })],
    scenes: [
      { id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] },
      { id: 'two', title: 'Two', beats: [{ id: 'b2', snapshotId: 'p2', speechSegmentId: 's2', moreSegmentIds: ['s3'] }] },
    ],
    transitions: [{ id: 't1', fromSnapshotId: 'p1', toSnapshotId: 'p2', durationSeconds: 1, ease: 'settle', path: 'straight' }],
  };
  const titleIn = (project: Project | null): ElementState | undefined => project?.story.snapshots.find((snapshot) => snapshot.id === 'p1')?.states.title;
  const plain = assembleFreeStory(answer, segments, 'story');

  it.each([
    ['estimate', estimateMeasurer],
    ['scaled 1', scaledMeasurer(1)],
  ])('assembles the same story with %s passed in', (_, measurer) => {
    expect(plain.project).not.toBeNull();
    expect(assembleFreeStory(answer, segments, 'story', { measurer })).toEqual(plain);
  });

  it('lays the title out lower under a measurer ten times as wide', () => {
    const wide = assembleFreeStory(answer, segments, 'story', { measurer: scaledMeasurer(10) });
    expect(titleIn(wide.project)?.height).toBeLessThan(titleIn(plain.project)?.height ?? -Infinity);
  });

  it('measures in the font given and draws the project in it, the palette kept', () => {
    const recording = recordingMeasurer();
    const palette = { primary: '#123456' };
    const { project } = assembleFreeStory({ ...answer, palette }, segments, 'story', { measurer: recording.measurer, font: 'lora' });
    expect(recording.styles.length).toBeGreaterThan(0);
    expect(recording.styles.every((style) => style.font === 'lora')).toBe(true);
    expect(project?.theme?.font).toBe('lora');
    expect(project?.theme?.palette).toMatchObject(palette);
  });

  it('sets no font without one', () => {
    expect(plain.project?.theme?.font).toBeUndefined();
  });

  it('ignores a font outside the catalogue: measured in Inter, no font set', () => {
    const unknown = JSON.parse('"Comic Sans"') as FreeStoryOptions['font'];
    const recording = recordingMeasurer();
    const { project } = assembleFreeStory(answer, segments, 'story', { measurer: recording.measurer, font: unknown });
    expect(recording.styles.length).toBeGreaterThan(0);
    expect(recording.styles.every((style) => style.font === 'inter')).toBe(true);
    expect(project?.theme?.font).toBeUndefined();
    expect(assembleFreeStory(answer, segments, 'story', { font: unknown })).toEqual(plain);
  });

  it.each(['heading', ''])('reports a text style %j the validation refuses, and does not throw', (style) => {
    const styled = (id: string, words: string): Json => ({ id, content: { kind: 'text', text: words, style } });
    const malformed: Json = {
      elements: [styled('title', 'The plan'), styled('note', 'Alone in main')],
      snapshots: [picture('p1', { areas: HEADER_MAIN, contents: { header: { ids: ['title'] }, main: { ids: ['note'] } } })],
      scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1', moreSegmentIds: ['s2', 's3'] }] }],
      transitions: [],
    };
    const result = assembleFreeStory(malformed, segments, 'story');
    expect(result.project).toBeNull();
    expect(result.faults).toEqual([
      'Invalid project: story.elements["title"].content.style: Invalid option: expected one of "title"|"body"|"caption"',
      'Invalid project: story.elements["note"].content.style: Invalid option: expected one of "title"|"body"|"caption"',
    ]);
  });
});
