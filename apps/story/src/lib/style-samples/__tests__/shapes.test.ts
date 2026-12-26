import { drawingContentSchema } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { arc, circle, drawing, fade, lettersAt, line, path, rect, ring, words } from '../shapes';

describe('shapes of a sample', () => {
  it('make a drawing the engine accepts, as large as the frame', () => {
    const parts = [rect(0, 0, 1920, 760, 'url(#sky)'), path('M0 0 H40 V40 Z', 'tone:primary'), circle(0, 0, 20, 'tone:warning', { fillOpacity: 0.2 }), line(arc(400, 400, 90, 0.7), 'tone:neutral', 8), ring(400, 400, 60, 'tone:neutral', 8)];
    const { content } = drawing('scene', parts, { gradients: [fade('sky', 'primary', 0, 0.35)] });
    expect(drawingContentSchema.safeParse(content).error).toBeUndefined();
    expect(content).toMatchObject({ width: 1920, height: 1080 });
  });

  it('fades one tone from top to bottom', () => {
    expect(fade('sky', 'primary', 0, 0.35)).toMatchObject({ x2: 0, y2: 1, stops: [{ color: 'tone:primary', opacity: 0 }, { color: 'tone:primary', opacity: 0.35 }] });
  });

  it('draws an arc clockwise from the top, the long way round for more than half', () => {
    expect(arc(100, 100, 50, 0.25)).toBe('M100 50 A50 50 0 0 1 150.0 100.0');
    expect(arc(100, 100, 50, 0.75)).toBe('M100 50 A50 50 0 1 1 50.0 100.0');
  });

  it('makes the box of words from the size of their letters', () => {
    expect(lettersAt(52, 10, 20, 300)).toEqual({ x: 10, y: 20, width: 300, height: 100, opacity: 1 });
    expect(lettersAt(52, 10, 20, 300, 2).height).toBe(150);
  });

  it('gives words a colour and weight on the element, the rest on the content', () => {
    expect(words('a', 'Good', 'title', { colour: 'positive', isBold: true, align: 'right' })).toEqual({
      id: 'a',
      tone: 'positive',
      look: { weight: 'bold' },
      content: { kind: 'text', text: 'Good', style: 'title', align: 'right' },
    });
  });
});
