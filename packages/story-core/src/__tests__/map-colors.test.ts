import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE, MAP_COLORS, regionFill, regionPaint, relativeLuminance, scaleColors } from '../index';
import type { Project } from '../types';
import { mapStory } from './map-helpers';

const BLUE = '#2563eb';

describe('the fill of a region', () => {
  it('is its colour when lit, whatever the map does', () => {
    for (const dim of [0, 0.55, 1]) expect(regionFill(BLUE, 1, dim)).toEqual({ color: BLUE, opacity: 1 });
  });

  it('equals the dimmed land when quiet', () => {
    for (const dim of [0, 0.25, 0.55, 0.85, 1]) {
      const fill = regionFill(BLUE, 0, dim);
      expect(fill.color).toBe(MAP_COLORS.land);
      expect(fill.opacity).toBeCloseTo(1 - dim, 10);
    }
  });

  it('is the colour alone, as strong as its highlight, on an invisible map', () => {
    const fill = regionFill(BLUE, 0.35, 1);
    expect(fill.color).toBe(BLUE);
    expect(fill.opacity).toBeCloseTo(0.35, 10);
  });

  it('is the colour laid over the land in between', () => {
    expect(regionFill('#ffffff', 0.5, 0)).toEqual({ color: '#959ba5', opacity: 1 });
    expect(regionFill(BLUE, 0.35, 0.55).opacity).toBeCloseTo(0.35 + 0.65 * 0.45, 10);
  });

  it('wants colours it can mix', () => {
    expect(() => regionFill('blue', 0.5, 0)).toThrow('"blue" is not a colour');
  });
});

describe('the paint of a region', () => {
  const project = (palette?: Record<string, string>): Project => {
    const base = mapStory([], ['FR', { code: 'DE', tone: 'accent' }]).project;
    return palette ? { ...base, theme: { palette } } : base;
  };

  it('is its tone in the theme, or primary', () => {
    expect(regionPaint(project(), 'europe-fr')).toEqual({ color: DEFAULT_PALETTE.primary, isNoData: false });
    expect(regionPaint(project(), 'europe-de').color).toBe(DEFAULT_PALETTE.accent);
    expect(regionPaint(project({ accent: '#00AA55' }), 'europe-de').color).toBe('#00AA55');
  });

  it('falls back for a palette entry that is not #rrggbb', () => {
    expect(regionPaint(project({ accent: 'rebeccapurple' }), 'europe-de').color).toBe(DEFAULT_PALETTE.accent);
    expect(regionPaint(project({ primary: '#fff' }), 'europe-fr').color).toBe(DEFAULT_PALETTE.primary);
  });

  it('is for regions only', () => {
    expect(() => regionPaint(project(), 'europe')).toThrow('"europe" is not a region');
  });
});

describe('the paint of a region with a value', () => {
  const regions = [{ code: 'PT', value: 6 }, { code: 'ES', value: 60 }, { code: 'FR', value: 400, tone: 'accent' as const }, { code: 'IE', value: null }, 'IT'];
  const { project } = mapStory([], regions);

  it('is the colour of its step, "no data" for null, and its tone without a value', () => {
    expect(regionPaint(project, 'europe-pt')).toEqual({ color: scaleColors(BLUE, 3)[0], step: 1, isNoData: false });
    expect(regionPaint(project, 'europe-fr')).toEqual({ color: scaleColors(BLUE, 3)[2], step: 3, isNoData: false });
    expect(regionPaint(project, 'europe-ie')).toEqual({ color: MAP_COLORS.noData, isNoData: true });
    expect(regionPaint(project, 'europe-it')).toEqual({ color: DEFAULT_PALETTE.primary, isNoData: false });
  });

  it('follows the brand colour', () => {
    expect(regionPaint({ ...project, theme: { palette: { primary: '#059669' } } }, 'europe-fr').color).toBe(scaleColors('#059669', 3)[2]);
  });
});

describe('the colours of a scale', () => {
  it('are these for the default blue', () => {
    expect(scaleColors(BLUE, 4)).toEqual(['#bad2fe', '#84aefe', '#5489f6', '#2361e9']);
  });

  it.each([BLUE, '#f59e0b', '#059669', '#be123c', '#ff00ff', '#fff3b0', '#0a0a12', '#ffffff'])('get darker at every step and stay apart from the land and from "no data": %s', (base) => {
    for (const steps of [3, 4, 5]) {
      const colors = scaleColors(base, steps);
      const light = colors.map(relativeLuminance);
      expect(colors).toHaveLength(steps);
      for (const [index, each] of light.slice(1).entries()) expect((light[index]! + 0.05) / (each + 0.05)).toBeGreaterThan(1.2);
      expect((light.at(-1)! + 0.05) / (relativeLuminance(MAP_COLORS.land) + 0.05)).toBeGreaterThanOrEqual(1.8);
      expect(colors).not.toContain(MAP_COLORS.noData);
    }
  });
});

describe('relativeLuminance', () => {
  it('goes from black to white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 3);
  });
});
