import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '../fixtures/key-frames';
import { assembleKeyFrames } from '../key-frames/assemble';
import { ESTIMATE_MEASURING, measuringFor } from '../measure';
import { perCharMeasurer } from './measurer-helpers';
import { BODY_LINE, bodyHeight, bodyLine, bodyLines, labelFits, twoLineFits, wrappedBodyLines } from '../text-lines';
import {
  BOX_LINE_HEIGHT,
  LINE_HEIGHTS,
  TEXT_KINDS,
  TEXT_STYLES,
  isLineHeightKeyword,
  lineHeightOf,
  readableHeight,
  textFont,
  textLineHeight,
  twoLineBox,
  TWO_LINE_BOX,
} from '../text-styles';
import { DEMO_FRAME, LINE_HEIGHT_KEYWORDS, SCHEMA_VERSION, type LineHeightKeyword, type Project, type SlotContent } from '../types';
import { validateProject } from '../validate';

type Json = Record<string, unknown>;

function projectWith(content: Json): Project {
  return {
    schemaVersion: SCHEMA_VERSION,
    frame: DEMO_FRAME,
    speech: { segments: [{ id: 's1', text: 'One.', durationSeconds: 2 }] },
    story: {
      id: 'story',
      elements: [{ id: 'words', content: content as unknown as SlotContent }],
      snapshots: [{ id: 'a', title: 'A', states: { words: { x: 10, y: 10, width: 400, height: 120, opacity: 1 } } }],
      sceneIds: ['scene-1'],
      scenes: { 'scene-1': { id: 'scene-1', beats: [{ id: 'beat-1', snapshotId: 'a', speechSegmentId: 's1' }] } },
      transitions: [],
    },
  };
}

const textOf = (content: Json): Json => ({ kind: 'text', text: 'Hello', ...content });

describe('the line-height keywords (TT P2.1)', () => {
  it('has six keywords with the Tailwind multiples, in order', () => {
    expect([...LINE_HEIGHT_KEYWORDS]).toEqual(['none', 'tight', 'snug', 'normal', 'relaxed', 'loose']);
    expect(Object.keys(LINE_HEIGHTS)).toEqual([...LINE_HEIGHT_KEYWORDS]);
    expect(Object.values(LINE_HEIGHTS)).toEqual([1, 1.25, 1.375, 1.5, 1.625, 2]);
  });

  it('knows a keyword from anything else', () => {
    for (const keyword of LINE_HEIGHT_KEYWORDS) expect(isLineHeightKeyword(keyword)).toBe(true);
    for (const other of ['wide', 'leading-tight', '', 'Tight', 1.4, undefined, null, 'toString']) expect(isLineHeightKeyword(other)).toBe(false);
  });

  it('gives a row its own line height when no keyword is written', () => {
    for (const kind of TEXT_KINDS) expect(lineHeightOf(kind)).toBe(TEXT_STYLES[kind].lineHeight);
    expect(lineHeightOf('statement')).toBe(BOX_LINE_HEIGHT);
    expect(lineHeightOf('body')).toBe(1.35);
    expect(lineHeightOf('title', 'loose')).toBe(2);
    expect(lineHeightOf('body', 'tight')).toBe(1.25);
    expect(lineHeightOf('title', 'wide' as unknown as LineHeightKeyword)).toBe(TEXT_STYLES.title.lineHeight);
    expect(lineHeightOf('body', 1.4 as unknown as LineHeightKeyword)).toBe(TEXT_STYLES.body.lineHeight);
  });

  it('reads the keyword of a text content', () => {
    expect(textLineHeight({ kind: 'text', text: 'a', lineHeight: 'snug' })).toBe('snug');
    expect(textLineHeight({ kind: 'text', text: 'a' })).toBeUndefined();
    expect(textLineHeight({ kind: 'text', text: 'a', lineHeight: 1.4 } as unknown as SlotContent)).toBeUndefined();
    expect(textLineHeight({ kind: 'icon', icon: 'lucide:star' })).toBeUndefined();
  });

  it('validates the keywords and keeps them', () => {
    for (const keyword of LINE_HEIGHT_KEYWORDS) {
      const result = validateProject(projectWith(textOf({ lineHeight: keyword })));
      expect(result.ok).toBe(true);
      const content = result.ok ? result.project.story.elements[0]?.content : undefined;
      expect(content).toMatchObject({ lineHeight: keyword });
    }
  });

  it('refuses a number, a CSS class or an empty value with one issue at content.lineHeight', () => {
    for (const bad of [1.4, '1.4', 'wide', 'leading-tight', '']) {
      const result = validateProject(projectWith(textOf({ lineHeight: bad })));
      expect(result.ok).toBe(false);
      const issues = result.ok ? [] : result.issues;
      expect(issues).toHaveLength(1);
      expect(issues[0]).toContain('content.lineHeight');
    }
  });

  it('leaves a text without lineHeight without the key', () => {
    const result = validateProject(projectWith(textOf({})));
    expect(result.ok).toBe(true);
    const content = result.ok ? result.project.story.elements[0]?.content : undefined;
    expect(content).toBeDefined();
    expect(Object.hasOwn(content ?? {}, 'lineHeight')).toBe(false);
  });

  it('carries lineHeight through assembleKeyFrames, and faults a number', () => {
    const { parcel } = KEY_FRAMES_FIXTURES;
    const withHeight = (value: unknown): Json => {
      const answer = JSON.parse(JSON.stringify(parcel.answer)) as Json;
      const elements = answer.elements as { id: string; content: Json }[];
      const title = elements.find((element) => element.id === 'title');
      if (title === undefined) throw new Error('the fixture has no title element');
      title.content.lineHeight = value;
      return answer;
    };
    const base = assembleKeyFrames(parcel.answer, parcel.segments, 'parcel');
    const tight = assembleKeyFrames(withHeight('tight'), parcel.segments, 'parcel');
    expect(tight.faults).toEqual(base.faults);
    expect(tight.project?.story.elements.find((element) => element.id === 'title')?.content).toMatchObject({ lineHeight: 'tight' });
    const number = assembleKeyFrames(withHeight(1.4), parcel.segments, 'parcel');
    expect(number.project).toBeNull();
    expect(number.faults.some((fault) => fault.includes('content.lineHeight'))).toBe(true);
  });
});

const unknownKeyword = 'wide' as unknown as LineHeightKeyword;
const text = (extra: Record<string, unknown>): SlotContent => ({ kind: 'text', text: 'Words', ...extra }) as SlotContent;
const WORDS = 'Usually within a week of the first call';

describe('the rule of a line height (TT P2.2)', () => {
  it('two-line box: exactly today with no keyword, scaled by the keyword otherwise', () => {
    expect(twoLineBox()).toBe(TWO_LINE_BOX);
    expect(twoLineBox(undefined)).toBe(TWO_LINE_BOX);
    expect(twoLineBox(unknownKeyword)).toBe(TWO_LINE_BOX);
    for (const k of LINE_HEIGHT_KEYWORDS) expect(twoLineBox(k)).toBeCloseTo((1.5 * LINE_HEIGHTS[k]) / 1.15, 10);
  });

  it('textFont keeps today numbers and shrinks two-line letters as the line height grows', () => {
    expect(textFont(165, 2)).toBe(57.199999999999996);
    expect(textFont(150, 2)).toBe(52);
    expect(textFont(150, 2, 'loose')).toBeCloseTo(29.9, 9);
    expect(textFont(150, undefined, 'loose')).toBe(textFont(150));
    expect(textFont(150, undefined, 'loose')).toBe(78);
    for (const k of LINE_HEIGHT_KEYWORDS) expect(2 * LINE_HEIGHTS[k] * textFont(120, 2, k)).toBeCloseTo(2 * 1.15 * textFont(120, 2), 9);
    const fonts = LINE_HEIGHT_KEYWORDS.map((k) => textFont(120, 2, k));
    fonts.slice(1).forEach((font, i) => expect(font).toBeLessThan(fonts[i]));
  });

  it('readableHeight judges a two-line text by its letters', () => {
    expect(readableHeight(text({ lineHeight: 'loose' }), 120)).toBe(120);
    expect(readableHeight(text({ lines: 2 }), 120)).toBe(120);
    expect(readableHeight(text({ lines: 2, lineHeight: 'loose' }), 120)).toBeCloseTo(69, 9);
    expect(readableHeight(text({ lines: 2, lineHeight: 'none' }), 120)).toBeCloseTo(138, 9);
    expect(readableHeight({ kind: 'icon', name: 'star' } as unknown as SlotContent, 120)).toBe(120);
  });

  it('a body line is 30 times its line height', () => {
    expect(bodyLine()).toBe(BODY_LINE);
    expect(bodyLine()).toBe(40.5);
    expect(bodyLine('relaxed')).toBe(48.75);
    expect(bodyLines(243)).toBe(6);
    expect(bodyLines(243, 'relaxed')).toBe(5);
    expect(bodyLines(90, 'none')).toBe(2);
    expect(bodyLines(243, unknownKeyword)).toBe(6);
    expect(bodyLines(0, 'loose')).toBe(0);
  });

  it('bodyHeight multiplies the same wrapped lines by the keyword line', () => {
    const measuring = measuringFor(undefined, perCharMeasurer(0.5));
    const words = 'word '.repeat(60).trim();
    const lines = wrappedBodyLines(measuring, words, 560);
    expect(lines).toBeGreaterThan(1);
    expect(bodyHeight(measuring, words, 560, 'loose')).toBe(lines * 60);
    expect(bodyHeight(measuring, words, 560)).toBe(lines * 40.5);
  });

  it('twoLineFits and labelFits follow the keyword', () => {
    const fits = (w: number, k?: LineHeightKeyword): boolean => twoLineFits(ESTIMATE_MEASURING, WORDS, 120, 'title', undefined, w, k);
    let width = 100;
    while (!fits(width)) width += 1;
    expect(fits(width - 1)).toBe(false);
    expect(fits(width, 'loose')).toBe(true);
    expect(fits(width, 'none')).toBe(false);
    const element = (k?: LineHeightKeyword) => ({ id: 'e', content: text({ text: WORDS, style: 'title', lines: 2, ...(k ? { lineHeight: k } : {}) }) });
    expect(labelFits(ESTIMATE_MEASURING, element(), { width, height: 120 })).toBe(true);
    expect(labelFits(ESTIMATE_MEASURING, element('none'), { width, height: 120 })).toBe(false);
  });
});
