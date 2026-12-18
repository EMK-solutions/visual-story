import { describe, expect, it, vi } from 'vitest';
import { browserFonts, fontLoads, isFontLoaded, loadFont, sampleChars } from '../font-loading';
import type { FontSet } from '../font-loading';

function fakeFonts(check: (font: string) => boolean, load: () => Promise<unknown> = () => Promise.resolve()) {
  return { check: vi.fn((font: string) => check(font)), load: vi.fn(load) } satisfies FontSet;
}

describe('sampleChars', () => {
  it('always holds the Latin probe', () => {
    expect(sampleChars('')).toBe('Ag');
  });
  it('is distinct, without white space, sorted', () => {
    expect(sampleChars('bb  a\n')).toBe('Aabg');
  });
  it('holds the characters of other scripts', () => {
    expect([...sampleChars('Мир')].sort()).toEqual(['A', 'g', 'М', 'и', 'р'].sort());
  });
  it('does not depend on the order', () => {
    expect(sampleChars('abc')).toBe(sampleChars('cba'));
  });
});

describe('fontLoads', () => {
  it('gives one string per stage weight for Inter', () => {
    const loads = fontLoads('inter');
    expect(loads).toHaveLength(7);
    expect(loads[0]).toBe("400 16px 'Inter Variable'");
    expect(loads[6]).toBe("750 16px 'Inter Variable'");
  });
  it('clamps weights to the axis of Lora', () => {
    const loads = fontLoads('lora');
    expect(loads).toHaveLength(6);
    expect(loads[5]).toBe("700 16px 'Lora Variable'");
  });
});

describe('isFontLoaded and loadFont', () => {
  it('is true only when every check is true, and passes the chars', () => {
    expect(isFontLoaded(fakeFonts(() => true), 'inter', 'Ag')).toBe(true);
    const some = fakeFonts((font) => !font.startsWith('600'));
    expect(isFontLoaded(some, 'inter', 'Ag')).toBe(false);
    expect(some.check).toHaveBeenCalledWith(expect.any(String), 'Ag');
  });
  it('loads once per face and resolves to undefined', async () => {
    const fonts = fakeFonts(() => false);
    await expect(loadFont(fonts, 'inter', 'Ag')).resolves.toBeUndefined();
    expect(fonts.load).toHaveBeenCalledTimes(7);
    expect(fonts.load).toHaveBeenCalledWith("400 16px 'Inter Variable'", 'Ag');
  });
  it('rejects when one load rejects', async () => {
    const fonts = fakeFonts(() => false, () => Promise.reject(new Error('no')));
    await expect(loadFont(fonts, 'inter', 'Ag')).rejects.toThrow('no');
  });
});

describe('browserFonts', () => {
  it('is null in node', () => {
    expect(browserFonts()).toBeNull();
  });
});
