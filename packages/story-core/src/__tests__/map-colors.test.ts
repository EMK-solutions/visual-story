import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE, MAP_COLORS, regionFill, regionPaint, relativeLuminance } from '../index';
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

describe('relativeLuminance', () => {
  it('goes from black to white', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 10);
    expect(relativeLuminance('#808080')).toBeCloseTo(0.2159, 3);
  });
});
