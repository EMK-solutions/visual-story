import { describe, expect, it } from 'vitest';
import type { NarrationDraft } from '../narration-draft';
import { toSpec } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { markOf, spokenSegments, withSegmentMarks, withSegmentTexts } from '../verbs/segment-marks';

const draftOf = (...says: number[][][]): NarrationDraft => ({
  title: 'T',
  scenes: [{ title: 'S', snapshots: says.map((say, index) => ({ name: `k${index + 1}`, layout: 'center', title: [], items: [{ label: `Item ${index + 1}` }], say })) }],
});
const specOf = (...say: string[]): StoryboardSpec => ({ title: 'T', scenes: [{ title: 'S', snapshots: [{ items: [{ label: 'One' }], say }] }] });
const sayOf = (spec: StoryboardSpec): string[] => spec.scenes[0]!.snapshots[0]!.say;

const TEXTS = ['One.', 'Two.', 'Three.'];

describe('segment marks', () => {
  it('stand for the numbers, one line per list', () => {
    expect(markOf(3)).toBe('⟦3⟧');
    expect(withSegmentMarks(draftOf([[3], [4, 5]])).scenes[0]!.snapshots[0]!.say).toEqual(['⟦3⟧', '⟦4⟧\n⟦5⟧']);
  });

  it.each([
    ['with a space', '⟦1⟧ ⟦2⟧'],
    ['with a break', '⟦1⟧\n⟦2⟧'],
  ])('become words apart by a line break when they were joined %s', (_name, line) => {
    expect(sayOf(withSegmentTexts(specOf(line, '⟦3⟧'), TEXTS))).toEqual(['One.\nTwo.', 'Three.']);
  });

  it('become words when they were joined both ways', () => {
    expect(sayOf(withSegmentTexts(specOf('⟦1⟧ ⟦2⟧\n⟦3⟧'), TEXTS))).toEqual(['One.\nTwo.\nThree.']);
  });

  it('let a line without one go', () => {
    expect(sayOf(withSegmentTexts(specOf('⟦1⟧', 'Face detection', '⟦2⟧'), TEXTS))).toEqual(['One.', 'Two.']);
  });

  it('give a number the script does not have a text of its own', () => {
    expect(sayOf(withSegmentTexts(specOf('⟦14⟧'), TEXTS))).toEqual(['segment 14']);
  });

  it('are not looked for in the words themselves', () => {
    expect(sayOf(withSegmentTexts(specOf('⟦1⟧ ⟦2⟧'), ['It shows ⟦1⟧ and ⟦2⟧.', '⟦1⟧']))).toEqual(['It shows ⟦1⟧ and ⟦2⟧.\n⟦1⟧']);
  });
});

describe('the words of a script in spec text', () => {
  const ODD = ['Two  spaces   here.', 'She said "go", then \'stop\'.', '- a dash first', '* a star', '+ a plus', '# a hash', '## two', '### Key snapshot: no', 'say: this', 'A · B · say: c', '"one quote only', '$& and $1'];

  it.each(ODD)('come back the same: %s', (text) => {
    const numbered = toSpec(withSegmentMarks(draftOf([[1]], [[2], [3, 4]], [[5, 6]])));
    const words = ['First.', text, text, text, text, 'Last.'];
    const spec = withSegmentTexts(numbered, words);
    const again = parseStoryboardSpec(formatStoryboardSpec(spec));
    expect(again.ok).toBe(true);
    expect(spokenSegments(again.spec)).toEqual(words);
    const alone = parseStoryboardSpec(formatStoryboardSpec(withSegmentTexts(toSpec(withSegmentMarks(draftOf([[1]]))), [text])));
    expect(spokenSegments(alone.spec)).toEqual([text]);
  });
});
