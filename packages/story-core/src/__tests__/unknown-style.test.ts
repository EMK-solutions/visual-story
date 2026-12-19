import { describe, expect, it } from 'vitest';
import { assembleFreeStory } from '../free/story';
import type { Measuring } from '../measure';
import type { Element } from '../types';
import { naturalSize } from '../verbs/children';
import { perCharMeasurer } from './measurer-helpers';

type Json = Record<string, unknown>;

const FAULT = /content\.style: Invalid option: expected one of "title"\|"body"\|"caption"/;
const PER_CHAR: Measuring = { measurer: perCharMeasurer(0.5), font: 'inter' };
const segments = [{ id: 's1', text: 'This is the plan.' }];

/** A text with a style the engine does not know, as a model may write it. */
const heading = (id: string, words: string): Json => ({ id, content: { kind: 'text', text: words, style: 'heading' } });
const panel = (paper: 'dark' | 'light'): Json => ({
  id: 'panel',
  content: { kind: 'panel', type: 'generic', paper, width: 800, height: 300, children: [{ ...heading('inside', 'Our plan'), box: { x: 40, y: 40, width: 720, height: 120 } }] },
});

/** One picture `header-main`: the title in `header`, the rest in `main`. */
const answerWith = (elements: Json[], main: Json): Json => ({
  elements: [{ id: 'title', content: { kind: 'text', text: 'The plan', style: 'title' } }, ...elements],
  snapshots: [{ id: 'p1', title: 'p1', kind: 'key', states: {}, areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main } }],
  scenes: [{ id: 'one', title: 'One', beats: [{ id: 'b1', snapshotId: 'p1', speechSegmentId: 's1' }] }],
  transitions: [],
});

const ANSWERS: ReadonlyArray<[string, Json]> = [
  ['a dark panel', answerWith([panel('dark')], { ids: ['panel'] })],
  ['a light panel', answerWith([panel('light')], { ids: ['panel'] })],
  ['an arranged row', answerWith([heading('left', 'First'), heading('right', 'Second')], { arrange: 'row', ids: ['left', 'right'] })],
];

describe('a text with an unknown style', () => {
  it('has the natural size of a statement', () => {
    const styled = { id: 'h', content: { kind: 'text', text: 'Hello', style: 'heading' } } as unknown as Element;
    const plain: Element = { id: 'h', content: { kind: 'text', text: 'Hello' } };
    expect(naturalSize(styled, [styled])).toEqual(naturalSize(plain, [plain]));
    expect(naturalSize(styled, [styled], PER_CHAR)).toEqual(naturalSize(plain, [plain], PER_CHAR));
  });

  it.each(ANSWERS)('in %s is a validation fault, not a crash', (_, answer) => {
    for (const options of [{}, { measurer: PER_CHAR.measurer, font: PER_CHAR.font }]) {
      const result = assembleFreeStory(answer, segments, 'story', options);
      expect(result.project).toBeNull();
      expect(result.faults.some((fault) => FAULT.test(fault))).toBe(true);
    }
  });
});
