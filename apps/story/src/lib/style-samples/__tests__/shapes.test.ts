import { drawingContentSchema } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { circle, drawing, ellipse, fade, group, line, path, rect, wave } from '../shapes';

describe('shapes of a sample', () => {
  it('make a drawing the engine accepts, as large as the frame', () => {
    const parts = [
      rect(0, 0, 1920, 760, 'url(#sky)'),
      path(wave(720), 'tone:primary'),
      group('translate(650 770)', [circle(0, 0, 20, 'tone:warning', { fillOpacity: 0.2 }), ellipse(0, 0, 20, 30, 'tone:accent'), line('M0 0 H40', 'tone:neutral', 8)]),
    ];
    const { content } = drawing('scene', parts, { gradients: [fade('sky', 'primary', 0, 0.35, 'down')] });
    expect(drawingContentSchema.safeParse(content).error).toBeUndefined();
    expect(content).toMatchObject({ width: 1920, height: 1080 });
  });

  it('fades one tone down or to the right', () => {
    expect(fade('sky', 'primary', 0, 0.35, 'down')).toMatchObject({ x2: 0, y2: 1, stops: [{ color: 'tone:primary', opacity: 0 }, { color: 'tone:primary', opacity: 0.35 }] });
    expect(fade('beam', 'warning', 0.6, 0, 'right')).toMatchObject({ x2: 1, y2: 0 });
  });

  it('draws a wave over the whole width', () => {
    expect(wave(720)).toMatch(/^M0 720 q60 -26 120 0 (t120 0 ){15}V1080 H0 Z$/);
  });
});
