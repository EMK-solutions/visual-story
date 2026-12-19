import { describe, expect, it } from 'vitest';
import { designFaults } from '../free/design-faults';
import { ESTIMATE_MEASURING, type Measuring } from '../measure';
import { bodyHeight } from '../text-lines';
import { textFont } from '../text-styles';
import { DEMO_FRAME, SCHEMA_VERSION, type Element, type Project } from '../types';
import { cardElements, type InlineCardElement } from '../verbs/cards';
import { partWords, widened } from '../verbs/card-widths';
import { childLayout, compositeLayout, naturalSize } from '../verbs/children';
import { perCharMeasurer } from './measurer-helpers';

const m: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
/** 52 characters, spaces included (what `perCharMeasurer` counts). */
const T = 'Everything the regional teams delivered this quarter';
/** `T` at a line box of 64 (a card's label, a stop's line): ceil(52 × 0.5 × textFont(64) + 0.4 × 64) = ceil(865.28 + 25.6). */
const T_AT_64 = 891;
/** `T` at the title band of a group or a list (72): ceil(52 × 0.5 × 37.44 + 28.8). */
const T_AT_72 = 1003;
/** `T` at the title box of an `icon-title-body` card (76): ceil(52 × 0.5 × 39.52 + 30.4). */
const T_AT_76 = 1058;
/** 400 characters of running text. */
const BODY_400 = 'Each region sent its numbers on time. '.repeat(11).slice(0, 400);

const title = (id: string, words: string, parentId?: string): Element => ({ id, content: { kind: 'text', text: words, style: 'title' }, ...(parentId ? { parentId } : {}) });
const cardOf = (content: InlineCardElement['content']): Element[] => cardElements({ id: 'c', content });
const widthOf = (elements: Element[], measuring?: Measuring): number => compositeLayout(elements[0] as Element, elements, undefined, measuring).size.width;

describe('partWords (TM P6.6)', () => {
  it('measures nothing without a text part, and nothing under the estimate', () => {
    expect(partWords(undefined, 64, m)).toBe(0);
    expect(partWords({ id: 'i', content: { kind: 'icon', icon: 'lucide:star' } }, 64, m)).toBe(0);
    expect(partWords(title('t', T), 64, ESTIMATE_MEASURING)).toBe(0);
  });

  it('measures the words with the room of a real measurer', () => {
    expect(textFont(64)).toBe(33.28);
    expect(partWords(title('t', T), 64, m)).toBe(T_AT_64);
  });

  it('widens only when the words are measured and need more', () => {
    expect(widened(440, 0, 168)).toBe(440);
    expect(widened(440, 100, 168)).toBe(440);
    expect(widened(440, 891, 168)).toBe(1059);
  });
});

describe('cards widen to their measured words (TM P6.6)', () => {
  it('icon-left: the icon, the words and the end', () => {
    const card = cardOf({ kind: 'card', icon: 'lucide:star', title: T });
    const layout = compositeLayout(card[0] as Element, card, undefined, m);
    expect(layout.size.width).toBe(144 + T_AT_64 + 24);
    expect(layout.boxes['c-title']?.width).toBe(T_AT_64);
    expect(widthOf(cardOf({ kind: 'card', icon: 'lucide:star', title: 'Box' }), m)).toBe(440);
    expect(widthOf(card)).toBe(440);
  });

  it('title-only: the words between the edges', () => {
    const card = cardOf({ kind: 'card', title: T });
    expect(widthOf(card, m)).toBe(32 + T_AT_64 + 24);
    expect(widthOf(card)).toBe(440);
  });

  it('icon-top: the words and their margins; a body takes its wrapped height with a real measurer', () => {
    expect(widthOf(cardOf({ kind: 'card', variant: 'icon-top', icon: 'lucide:star', title: T }), m)).toBe(T_AT_64 + 48);
    expect(widthOf(cardOf({ kind: 'card', variant: 'icon-top', icon: 'lucide:star', title: T }))).toBe(320);
    const withBody = cardOf({ kind: 'card', variant: 'icon-top', icon: 'lucide:star', title: 'Box', body: BODY_400 });
    const estimate = compositeLayout(withBody[0] as Element, withBody);
    expect(estimate.boxes['c-body']).toMatchObject({ width: 272, height: 120 });
    const measured = compositeLayout(withBody[0] as Element, withBody, undefined, m);
    const high = bodyHeight(m, BODY_400, 272);
    expect(high).toBeGreaterThan(120);
    expect(measured.boxes['c-body']).toMatchObject({ width: 272, height: high });
    expect(measured.size.height).toBe(estimate.size.height + high - 120);
  });

  it('icon-title-body: 960 × 460 under the estimate; a measured body grows it, a measured title widens it', () => {
    const card = cardOf({ kind: 'card', icon: 'lucide:star', title: 'Box', body: BODY_400 });
    const estimate = compositeLayout(card[0] as Element, card);
    expect(estimate.size).toEqual({ width: 960, height: 460 });
    expect(estimate.boxes['c-body']).toEqual({ x: 40, y: 190, width: 880, height: 230 });
    const high = Math.max(230, bodyHeight(m, BODY_400, 880));
    expect(high).toBeGreaterThan(230);
    const measured = compositeLayout(card[0] as Element, card, undefined, m);
    expect(measured.boxes['c-body']).toEqual({ x: 40, y: 190, width: 880, height: high });
    expect(measured.size).toEqual({ width: 960, height: 460 + high - 230 });
    const long = cardOf({ kind: 'card', icon: 'lucide:star', title: T, body: 'Short.' });
    const wide = compositeLayout(long[0] as Element, long, undefined, m);
    expect(wide.size.width).toBe(Math.max(960, 180 + T_AT_76 + 40));
    expect(wide.boxes['c-title']).toEqual({ x: 180, y: 58, width: T_AT_76, height: 76 });
    expect(compositeLayout(long[0] as Element, long).size.width).toBe(960);
  });

  it('stop: its caption or its label and the room on both sides', () => {
    const stop: Element[] = [
      { id: 's', content: { kind: 'card', variant: 'stop', titleId: 's-name', captionId: 's-when', dotId: 's-dot' } },
      title('s-name', T, 's'),
      { id: 's-when', parentId: 's', content: { kind: 'text', text: 'May', style: 'caption' } },
      { id: 's-dot', parentId: 's', content: { kind: 'shape', shape: 'circle' } },
    ];
    expect(widthOf(stop, m)).toBe(T_AT_64 + 16);
    expect(widthOf(stop)).toBe(360);
  });
});

describe('groups and lists widen to their measured title (TM P6.6)', () => {
  const two = (parentId: string): Element[] => [
    ...cardElements({ id: 'a', parentId, content: { kind: 'card', icon: 'lucide:star', title: 'A' } }),
    ...cardElements({ id: 'b', parentId, content: { kind: 'card', icon: 'lucide:star', title: 'B' } }),
  ];

  it('a group: the title band as wide as its words, and its icon beside them', () => {
    const group: Element[] = [{ id: 'g', content: { kind: 'group', titleId: 'g-title', layout: 'column' } }, title('g-title', T, 'g'), ...two('g')];
    expect(naturalSize(group[0] as Element, group, m).width).toBe(T_AT_72 + 56);
    expect(naturalSize(group[0] as Element, group).width).toBe(496);
    const withIcon: Element[] = [
      { id: 'g', content: { kind: 'group', titleId: 'g-title', iconId: 'g-icon', layout: 'column' } },
      title('g-title', T, 'g'),
      { id: 'g-icon', parentId: 'g', content: { kind: 'icon', icon: 'lucide:users' } },
      ...two('g'),
    ];
    expect(naturalSize(withIcon[0] as Element, withIcon, m).width).toBe(T_AT_72 + 80 + 56);
    expect(naturalSize(withIcon[0] as Element, withIcon).width).toBe(496);
  });

  it('a list of two short cards: as wide as its title', () => {
    const list: Element[] = [
      { id: 'l', content: { kind: 'list', titleId: 'l-title' } },
      title('l-title', T, 'l'),
      ...two('l'),
    ];
    expect(naturalSize(list[0] as Element, list, m).width).toBe(T_AT_72 + 56);
    expect(naturalSize(list[0] as Element, list).width).toBe(520);
  });
});

describe('a measured card is not cut (TM P6.6)', () => {
  it('raises no cut fault for the title of an icon-left card at its natural size', () => {
    const card = cardOf({ kind: 'card', icon: 'lucide:star', title: T });
    const size = naturalSize(card[0] as Element, card, m);
    const children = childLayout(card[0] as Element, card, undefined, undefined, m);
    const project: Project = {
      schemaVersion: SCHEMA_VERSION,
      frame: DEMO_FRAME,
      speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
      story: {
        id: 'story',
        elements: card,
        snapshots: [{ id: 'p1', title: 'One', kind: 'key', states: { c: { x: 100, y: 400, ...size, opacity: 1 }, ...children } }],
        sceneIds: ['sc'],
        scenes: { sc: { id: 'sc', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] } },
        transitions: [],
      },
    };
    expect(designFaults(project, undefined, m.measurer).join(' ')).not.toContain('"c-title"');
  });
});
