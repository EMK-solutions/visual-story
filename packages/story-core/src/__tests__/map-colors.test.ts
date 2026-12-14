import { describe, expect, it } from 'vitest';
import { DEFAULT_BACKGROUND, DEFAULT_PALETTE, MAP_COLORS, mapColors, regionFill, regionPaint, relativeLuminance, scaleColors, stageLook, validateProject, wallColor } from '../index';
import type { Project } from '../types';
import { mapStory } from './map-helpers';

const BLUE = '#2563eb';
const { land: LAND, noData: NO_DATA } = MAP_COLORS.dark;
/** How far two colours are apart, as WCAG defines it. */
const contrast = (one: string, other: string): number => {
  const [lighter, darker] = [relativeLuminance(one), relativeLuminance(other)].sort((a, b) => b - a) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
};

describe('the sides of a raised country', () => {
  it.each(['dark', 'light'] as const)('are clearly darker than its top for every step of the colours, on a %s stage', (stage) => {
    for (const steps of [1, 3, 5]) {
      for (const color of [...scaleColors(BLUE, steps, stage), MAP_COLORS[stage].noData, MAP_COLORS[stage].land]) {
        expect(relativeLuminance(wallColor(color, stage))).toBeLessThan(relativeLuminance(color));
        expect(contrast(color, wallColor(color, stage))).toBeGreaterThan(1.3);
      }
    }
  });
});

describe('the fill of a region', () => {
  it('is its colour when lit, whatever the map does', () => {
    for (const dim of [0, 0.55, 1]) expect(regionFill(BLUE, 1, dim, LAND)).toEqual({ color: BLUE, opacity: 1 });
  });

  it('equals the dimmed land when quiet', () => {
    for (const dim of [0, 0.25, 0.55, 0.85, 1]) {
      const fill = regionFill(BLUE, 0, dim, LAND);
      expect(fill.color).toBe(LAND);
      expect(fill.opacity).toBeCloseTo(1 - dim, 10);
    }
  });

  it('is the colour alone, as strong as its highlight, on an invisible map', () => {
    const fill = regionFill(BLUE, 0.35, 1, LAND);
    expect(fill.color).toBe(BLUE);
    expect(fill.opacity).toBeCloseTo(0.35, 10);
  });

  it('is the colour laid over the land in between', () => {
    expect(regionFill('#ffffff', 0.5, 0, LAND)).toEqual({ color: '#959ba5', opacity: 1 });
    expect(regionFill(BLUE, 0.35, 0.55, LAND).opacity).toBeCloseTo(0.35 + 0.65 * 0.45, 10);
  });

  it('wants colours it can mix', () => {
    expect(() => regionFill('blue', 0.5, 0, LAND)).toThrow('"blue" is not a colour');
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
  const regions = [{ code: 'PT', value: 6 }, { code: 'ES', value: 60 }, { code: 'FR', value: 400, tone: 'accent' as const }, { code: 'IE', value: null }, { code: 'IT', tone: 'accent' as const }];
  const { project } = mapStory([], regions);

  it('is the colour of its step, "no data" for null, and its tone without a value', () => {
    expect(regionPaint(project, 'europe-pt')).toEqual({ color: scaleColors(BLUE, 3)[0], step: 1, isNoData: false });
    expect(regionPaint(project, 'europe-fr')).toEqual({ color: scaleColors(BLUE, 3)[2], step: 3, isNoData: false });
    expect(regionPaint(project, 'europe-ie')).toEqual({ color: NO_DATA, isNoData: true });
    expect(regionPaint(project, 'europe-it')).toEqual({ color: DEFAULT_PALETTE.accent, isNoData: false });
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
      expect((light.at(-1)! + 0.05) / (relativeLuminance(LAND) + 0.05)).toBeGreaterThanOrEqual(1.8);
      expect(colors).not.toContain(NO_DATA);
    }
  });
});

describe('a map on a light stage', () => {
  const STAGE = '#f8fafc';
  const { land, noData } = MAP_COLORS.light;

  it.each([BLUE, '#f59e0b', '#059669', '#be123c', '#fff3b0', '#0a0a12', '#737373'])('has steps that get darker and stay apart from the stage, from quiet land and from "no data": %s', (base) => {
    for (const steps of [3, 4, 5]) {
      const colors = scaleColors(base, steps, 'light');
      for (const [index, each] of colors.slice(1).entries()) {
        expect(relativeLuminance(each)).toBeLessThan(relativeLuminance(colors[index]!));
        expect(contrast(each, colors[index]!)).toBeGreaterThan(1.2);
      }
      expect(contrast(colors[0]!, STAGE)).toBeGreaterThan(1.6);
      expect(relativeLuminance(colors[0]!)).toBeLessThan(relativeLuminance(land));
      expect(contrast(colors[0]!, land)).toBeGreaterThan(1.2);
      expect(colors).not.toContain(noData);
    }
  });

  it('has quiet land that differs from the stage as much as on the dark one, also when dimmed', () => {
    const dimmed = (color: string, stage: string): string => regionFill(color, 1 - 0.55, 0, stage).color;
    const dark = { whole: contrast(LAND, DEFAULT_BACKGROUND), dimmed: contrast(dimmed(LAND, DEFAULT_BACKGROUND), DEFAULT_BACKGROUND) };
    expect(contrast(land, STAGE)).toBeGreaterThan(0.9 * dark.whole);
    expect(contrast(dimmed(land, STAGE), STAGE)).toBeGreaterThan(0.95 * dark.dimmed);
  });
});

describe('the colours of a map in a theme', () => {
  const themed = (background?: string, palette: Record<string, string> = {}): Pick<Project, 'theme'> => ({ theme: { palette, ...(background ? { background } : {}) } });

  it('are those of the dark stage without a theme, or without a background in it', () => {
    const dark = { land: '#2b374a', border: '#0b1220', noData: '#94a3b8' };
    expect(mapColors({})).toEqual(dark);
    expect(mapColors(themed())).toEqual(dark);
  });

  it('follow the background: its look, and itself as the border', () => {
    expect(mapColors(themed('#fffbeb'))).toEqual({ ...MAP_COLORS.light, border: '#fffbeb' });
    expect(mapColors(themed('#1c1917'))).toEqual({ ...MAP_COLORS.dark, border: '#1c1917' });
    expect(['#ffffff', '#fde68a', '#808080', '#2563eb', '#000000'].map((background) => stageLook(themed(background)))).toEqual(['light', 'light', 'light', 'dark', 'dark']);
  });

  it('have the tint of "neutral": greys only for a grey one, as light as before', () => {
    const isGrey = (hex: string): boolean => new Set([hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]).size === 1;
    for (const background of ['#121212', '#fafafa']) {
      const { land, noData } = mapColors(themed(background, { neutral: '#525252' }));
      expect([land, noData].map(isGrey)).toEqual([true, true]);
      expect(contrast(land, MAP_COLORS[stageLook(themed(background))].land)).toBeLessThan(1.05);
    }
    expect(scaleColors('#737373', 4).map(isGrey)).toEqual([true, true, true, true]);
    const [red, , blue] = [1, 3, 5].map((start) => parseInt(mapColors(themed(undefined, { neutral: '#57534e' })).land.slice(start, start + 2), 16));
    expect(red).toBeGreaterThan(blue!);
  });

  it('reach the steps and "no data"', () => {
    const { project } = mapStory([], [{ code: 'PT', value: 6 }, { code: 'ES', value: 60 }, { code: 'FR', value: 400 }, { code: 'IE', value: null }]);
    const light: Project = { ...project, theme: { palette: {}, background: '#f8fafc' } };
    expect(regionPaint(light, 'europe-pt').color).toBe(scaleColors(BLUE, 3, 'light')[0]);
    expect(regionPaint(light, 'europe-ie').color).toBe(MAP_COLORS.light.noData);
  });

  it('need a background that can be mixed', () => {
    const { project } = mapStory([], ['FR']);
    expect(validateProject({ ...project, theme: { palette: {}, background: '#f8fafc' } }).ok).toBe(true);
    expect(validateProject({ ...project, theme: { palette: {}, background: 'white' } })).toEqual({ ok: false, issues: ['theme.background: background must be a colour like #f8fafc'] });
  });
});

describe('relativeLuminance', () => {
  it('goes from black to white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 3);
  });
});
