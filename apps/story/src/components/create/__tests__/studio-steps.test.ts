import { describe, expect, it } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS } from '@/lib/storyboard-doc';
import { DOC_ID, storedDoc } from './fake-api';
import { STUDIO_STEPS, isStepOpen, lookNames, lookWords, nextStep, parseStudioParams, stepMeta, studioUrl, versionPlace } from '../studio-steps';

const ID = DOC_ID;
const scene = (speech: string) => ({ id: 'scene-1', title: '', shows: '', speech });
const doc = (settings = DEFAULT_STORYBOARD_SETTINGS, scenes: ReturnType<typeof scene>[] = []) => ({ settings, scenes, versions: [], currentVersionId: null });

describe('parseStudioParams', () => {
  it('defaults to no storyboard and step 1', () => {
    expect(parseStudioParams({})).toEqual({ id: null, editionId: null, step: 1 });
  });

  it('reads a valid id and step 2', () => {
    expect(parseStudioParams({ id: ID, step: '2' })).toEqual({ id: ID, editionId: null, step: 2 });
  });

  it('reads steps 3 and 4', () => {
    expect(parseStudioParams({ step: '3' }).step).toBe(3);
    expect(parseStudioParams({ step: '4' }).step).toBe(4);
  });

  it('opens step 1 for any other step', () => {
    for (const step of ['5', '0', 'x', 'constructor', undefined]) expect(parseStudioParams({ step }).step).toBe(1);
  });

  it('uses the first value of an array', () => {
    expect(parseStudioParams({ id: [ID], step: ['2', '1'] })).toEqual({ id: ID, editionId: null, step: 2 });
  });

  it('refuses ids that are not storyboard ids', () => {
    for (const id of ['../x', 'Q3', '']) expect(parseStudioParams({ id }).id).toBeNull();
  });
});

describe('versionPlace', () => {
  const ids = (...names: string[]) => names.map((id) => ({ id }));

  it('counts, and names the version when its number is not its place', () => {
    expect(versionPlace(ids('v1', 'v2'), 'v2')).toBe('Version 2 of 2');
    expect(versionPlace(ids('v3', 'v5'), 'v5')).toBe('v5 · 2 of 2');
  });
});

describe('studioUrl', () => {
  it('names a variant that was chosen', () => {
    expect(studioUrl(ID, 2, 'e2')).toBe(`/create?id=${ID}&edition=e2&step=2`);
    expect(parseStudioParams({ id: ID, edition: 'e2' }).editionId).toBe('e2');
    expect(parseStudioParams({ id: ID, edition: '../x' }).editionId).toBeNull();
  });

  it('has no query without an id', () => {
    expect(studioUrl(null, 2)).toBe('/create');
  });

  it('keeps the id and step', () => {
    expect(studioUrl(ID, 2)).toBe(`/create?id=${ID}&step=2`);
    expect(studioUrl(ID, 4).endsWith('&step=4')).toBe(true);
  });
});

describe('lookNames', () => {
  it('names the presets and the font', () => {
    expect(lookNames(DEFAULT_STORYBOARD_SETTINGS)).toEqual(['Business presentation', 'Balanced', 'Midnight', 'Inter']);
  });

  it('marks an own style and pace', () => {
    const settings = { ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'business' as const, text: 'Mine' }, pace: { presetId: 'by-content' as const, text: 'Slow' } };
    expect(lookNames(settings).slice(0, 2)).toEqual(['Business presentation (custom)', 'Balanced (custom)']);
  });

  it('says that the model chooses the colours', () => {
    expect(lookNames({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'model' })[2]).toBe("Model's colours");
  });
});

describe('lookWords', () => {
  it('names the colours and the font of a version', () => {
    expect(lookWords({ theme: 'midnight', font: 'inter' })).toBe('Midnight, Inter');
    expect(lookWords({ theme: null, font: 'lora' })).toBe("Model's colours, Lora");
  });
});

describe('stepMeta', () => {
  it('names style, pace and colours of step 1', () => {
    expect(stepMeta(1, doc(), null)).toBe('Business presentation · Balanced · Midnight');
  });

  it('marks a style with own text', () => {
    const settings = { ...DEFAULT_STORYBOARD_SETTINGS, style: { presetId: 'business' as const, text: 'Mine' } };
    expect(stepMeta(1, doc(settings), null)).toBe('Business presentation (custom) · Balanced · Midnight');
  });

  it("says Model's colours when the model chooses", () => {
    expect(stepMeta(1, doc({ ...DEFAULT_STORYBOARD_SETTINGS, themeId: 'model' }), null).endsWith("Model's colours")).toBe(true);
  });

  it('counts the scenes and words of step 2', () => {
    expect(stepMeta(2, doc(), null)).toBe('No scenes yet');
    expect(stepMeta(2, doc(undefined, [scene('One two three')]), null)).toBe('1 scene · 3 words');
    expect(stepMeta(2, doc(undefined, [scene('One two three'), scene('Four five six seven')]), null)).toBe('2 scenes · 7 words');
  });

  it('asks for words before step 3 and names its action after', () => {
    expect(stepMeta(3, doc(), null)).toBe('Add words first');
    expect(stepMeta(3, doc(undefined, [scene('  ')]), null)).toBe('Add words first');
    expect(stepMeta(3, doc(undefined, [scene('# Risks\n> Two boxes')]), null)).toBe('Add words first');
    expect(stepMeta(3, doc(undefined, [scene('Words')]), null)).toBe('Key frames for your scenes');
  });

  it('names the version shown in step 4, also when another one is current', () => {
    expect(stepMeta(4, doc(), null)).toBe('No versions yet');
    expect(stepMeta(4, storedDoc(), 'v1')).toBe('Version 1 of 1 · Storyboard');
    const base = storedDoc();
    const v1 = base.versions[0] as NonNullable<(typeof base.versions)[0]>;
    const two = storedDoc({ versions: [v1, { ...v1, id: 'v2', mode: 'animated' }] });
    expect(stepMeta(4, two, 'v1')).toBe('Version 1 of 2 · Storyboard');
    expect(stepMeta(4, two, 'v2')).toBe('Version 2 of 2 · Animated draft');
    expect(stepMeta(4, two, null)).toBe('2 versions');
  });
});

describe('isStepOpen', () => {
  it('opens steps 1 to 3 always and step 4 with a version', () => {
    expect([1, 2, 3].map((step) => isStepOpen(step as 1 | 2 | 3, doc()))).toEqual([true, true, true]);
    expect(isStepOpen(4, doc())).toBe(false);
    expect(isStepOpen(4, storedDoc())).toBe(true);
  });
});

describe('STUDIO_STEPS', () => {
  it('names the four steps', () => {
    expect(STUDIO_STEPS.map((info) => info.title)).toEqual(['Brief', 'Script', 'Create', 'Review']);
  });
});

describe('nextStep', () => {
  it('leads on from steps 1 and 2; steps 3 and 4 have their action elsewhere', () => {
    expect(nextStep(1)).toEqual({ label: 'Next: Script', to: 2 });
    expect(nextStep(2)).toEqual({ label: 'Next: Create', to: 3 });
    expect(nextStep(3)).toBeNull();
    expect(nextStep(4)).toBeNull();
  });
});
