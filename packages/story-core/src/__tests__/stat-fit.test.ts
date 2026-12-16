import { describe, expect, it } from 'vitest';
import { STAT_HEIGHT, measureStat, statFit, type StatContent } from '../index';

const stat = (label: string, extra: Partial<StatContent> = {}): StatContent => ({ kind: 'stat', value: 7, prefix: '+', label, sizedBy: 'box', ...extra });

describe('statFit', () => {
  it('lets the height alone set the scale when no width is given', () => {
    expect(statFit(stat('Week two sign-ups'), undefined, 420)).toEqual({ scale: 420 / STAT_HEIGHT.captioned, lines: 1 });
  });

  it('keeps one line in a box wide enough for it', () => {
    const content = stat('Week two sign-ups');
    const { width, height } = measureStat(content).size;
    expect(statFit(content, width * 1.2, height * 1.2)).toEqual({ scale: 1.2, lines: 1 });
  });

  it('puts a long label on two lines in a tall, narrow box, and fits the box at the sides', () => {
    const content = stat('Week two sign-ups');
    const fit = statFit(content, 570, 420);
    expect(fit.lines).toBe(2);
    expect(measureStat({ ...content, labelLines: 2 }).size.width * fit.scale).toBeLessThanOrEqual(570);
    expect(STAT_HEIGHT.wrapped * fit.scale).toBeLessThanOrEqual(420);
  });

  it('shrinks a label of one word that cannot be split, so it is not cut at the sides', () => {
    const content = stat('Registrations');
    const fit = statFit(content, 300, 420);
    expect(fit.lines).toBe(1);
    expect(measureStat(content).size.width * fit.scale).toBeLessThanOrEqual(300);
  });

  it('always gives two lines to a stat that asks for them', () => {
    expect(statFit(stat('Done', { labelLines: 2 }), 2000, 414).lines).toBe(2);
  });
});
