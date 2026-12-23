import { describe, expect, it } from 'vitest';
import type { DrawingContent, DrawingNode } from '../drawing';
import { wordsReachOut } from '../drawing-paint';

const drawing = (...parts: DrawingNode[]): DrawingContent => ({ kind: 'drawing', width: 900, height: 1040, parts });
const word = (x: number, text = '95%'): DrawingNode => ({ tag: 'text', attrs: { x, y: 475, fontSize: 41, fontWeight: 700, textAnchor: 'end' }, text });
const rect = (x: number): DrawingNode => ({ tag: 'rect', attrs: { x, y: 35, width: 758, height: 945, fill: '#94a3b8' } });

describe('wordsReachOut', () => {
  it('finds a label that starts just outside its drawing', () => {
    expect(wordsReachOut(drawing(rect(110), word(87)))).toBe(true);
    expect(wordsReachOut(drawing(rect(110), word(140)))).toBe(false);
  });

  it('leaves the edge as it is for words far outside, and with another part outside or of unknown place', () => {
    expect(wordsReachOut(drawing(rect(110), word(87, 'On-time delivery')))).toBe(false);
    expect(wordsReachOut(drawing(rect(-60), word(87)))).toBe(false);
    expect(wordsReachOut(drawing({ ...rect(110), attrs: { ...rect(110).attrs, transform: 'rotate(4)' } }, word(87)))).toBe(false);
  });
});
