import { describe, expect, it } from 'vitest';
import { compactChildren, compactSize } from '../areas/compact';
import { loneTextBox } from '../areas/leaf-fit';
import { contentNeeds } from '../areas/needs';
import { resolvePicture, type PictureContext } from '../areas/picture';
import type { AreaRole } from '../areas/types';
import { arranged } from '../free/arrange';
import { expandFreeScene } from '../free/helpers';
import { estimateMeasurer, type Measuring } from '../measure';
import { DEMO_FRAME, type Element } from '../types';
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

  it('halves a width-bound line under a measurer twice as wide', () => {
    expect(heightOf(scaled(2))).toBeCloseTo(heightOf() / 2, 6);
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

  it('keeps composites on the estimate', () => {
    const group: Element = { id: 'g', content: { kind: 'group', titleId: 'g-title', layout: 'column' } };
    const title: Element = { id: 'g-title', parentId: 'g', content: { kind: 'text', text: WORDS } };
    const child: Element = { id: 'g-note', parentId: 'g', content: { kind: 'text', text: WORDS } };
    const elements = [group, title, child];
    expect(naturalSize(group, elements, scaled(2))).toEqual(naturalSize(group, elements));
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
