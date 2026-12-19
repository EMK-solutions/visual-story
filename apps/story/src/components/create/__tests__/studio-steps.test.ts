import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import { STUDIO_STEPS, parseStudioParams, stepMeta, studioUrl } from '../studio-steps';

const ID = 'q3-review-1a2b3c';
const scene = (speech: string) => ({ id: 'scene-1', title: '', shows: '', speech });
const doc = (settings = DEFAULT_STORYBOARD_SETTINGS, scenes: ReturnType<typeof scene>[] = []) => ({ settings, scenes });

describe('parseStudioParams', () => {
  it('defaults to no storyboard and step 1', () => {
    expect(parseStudioParams({})).toEqual({ id: null, step: 1 });
  });

  it('reads a valid id and step 2', () => {
    expect(parseStudioParams({ id: ID, step: '2' })).toEqual({ id: ID, step: 2 });
  });

  it('opens step 1 for any other step', () => {
    for (const step of ['3', '4', 'x', undefined]) expect(parseStudioParams({ step }).step).toBe(1);
  });

  it('uses the first value of an array', () => {
    expect(parseStudioParams({ id: [ID], step: ['2', '1'] })).toEqual({ id: ID, step: 2 });
  });

  it('refuses ids that are not storyboard ids', () => {
    for (const id of ['../x', 'Q3', '']) expect(parseStudioParams({ id }).id).toBeNull();
  });
});

describe('studioUrl', () => {
  it('has no query without an id', () => {
    expect(studioUrl(null, 2)).toBe('/create');
  });

  it('keeps the id and step', () => {
    expect(studioUrl(ID, 2)).toBe(`/create?id=${ID}&step=2`);
  });
});

describe('stepMeta', () => {
  it('names style, pace and colours of step 1', () => {
    expect(stepMeta(1, doc())).toBe('Business presentation · Balanced · Midnight');
  });

  it('marks a style with own text', () => {
    const settings = { ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'business' as const, text: 'Mine' } };
    expect(stepMeta(1, doc(settings))).toBe('Business presentation (custom) · Balanced · Midnight');
  });

  it("says Model's colours when the model chooses", () => {
    expect(stepMeta(1, doc({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'model' })).endsWith("Model's colours")).toBe(true);
  });

  it('counts the scenes and words of step 2', () => {
    expect(stepMeta(2, doc())).toBe('No scenes yet');
    expect(stepMeta(2, doc(undefined, [scene('One two three')]))).toBe('1 scene · 3 words');
    expect(stepMeta(2, doc(undefined, [scene('One two three'), scene('Four five six seven')]))).toBe('2 scenes · 7 words');
  });

  it('says the later steps come next', () => {
    expect(stepMeta(3, doc())).toBe('Comes next');
    expect(stepMeta(4, doc())).toBe('Comes next');
  });
});

describe('STUDIO_STEPS', () => {
  it('opens steps 1 and 2 only', () => {
    expect(STUDIO_STEPS.map((info) => info.isOpen)).toEqual([true, true, false, false]);
  });
});
