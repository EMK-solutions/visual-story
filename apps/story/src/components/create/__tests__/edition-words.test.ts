import { describe, expect, it } from 'vitest';
import { copyProblem, editionLook, editionStanding, lookSharing, sharingWords, suggestedName, withOpenEdition } from '../edition-words';
import { ORIGINAL, storedDoc } from './fake-api';

const TALL = { ...ORIGINAL, id: 'e2', name: 'Tall', shape: '9:16' as const };
const OWN = { ...ORIGINAL, id: 'e3', name: 'Bold', hasOwnLook: true, look: { ...ORIGINAL.look, font: 'lora' as const } };

describe('suggestedName', () => {
  it('goes by the shape when it is a new one, with a number when the name is taken', () => {
    expect(suggestedName([ORIGINAL], ORIGINAL, '9:16')).toBe('Tall');
    expect(suggestedName([ORIGINAL], ORIGINAL, '16:9')).toBe('New look');
    expect(suggestedName([ORIGINAL, { ...ORIGINAL, name: 'Tall' }, { ...ORIGINAL, name: 'Tall 2' }], ORIGINAL, '9:16')).toBe('Tall 3');
  });
});

describe('copyProblem', () => {
  it('lets key frames come along in the same shape only', () => {
    expect(copyProblem(ORIGINAL, '16:9')).toBeNull();
    expect(copyProblem(ORIGINAL, '9:16')).toContain('one shape');
    // The format was changed since the key frames were made.
    expect(copyProblem({ ...ORIGINAL, shape: '9:16' }, '16:9')).toBeNull();
    expect(copyProblem({ ...ORIGINAL, shape: '9:16' }, '9:16')).toContain('one shape');
    expect(copyProblem({ ...ORIGINAL, keyFramesId: null }, '16:9')).toBe('"Original" has no key frames yet.');
  });
});

describe('editionStanding', () => {
  it('says nothing that is not known', () => {
    expect(editionStanding(ORIGINAL, undefined)).toBeNull();
    expect(editionStanding(ORIGINAL, { outdated: 0, isLookNew: false })).toBe('up to date');
    expect(editionStanding(ORIGINAL, { outdated: 1, isLookNew: null })).toBe('1 scene out of date');
    expect(editionStanding({ keyFramesId: null }, { outdated: null, isLookNew: null })).toBe('no key frames yet');
  });

  it('says that key frames do not have the look of now', () => {
    expect(editionStanding(ORIGINAL, { outdated: 0, isLookNew: true })).toBe('new look not applied');
    expect(editionStanding(ORIGINAL, { outdated: 2, isLookNew: true })).toBe('2 scenes out of date, new look not applied');
  });
});

describe('the look of variants in words', () => {
  it('names a look only when it is an own one, and only what differs', () => {
    const all = [ORIGINAL, TALL, OWN];
    expect(all.map((edition) => editionLook(edition, all))).toEqual(['16:9', '9:16', '16:9 · Own look: Lora']);
    expect(editionLook({ ...OWN, look: ORIGINAL.look }, all)).toBe('16:9 · Own look, still the same');
  });

  it('says for how many variants the look counts, archived ones left out', () => {
    const words = (...[editions, id]: Parameters<typeof lookSharing>) => sharingWords(lookSharing(editions, id));
    expect(words([ORIGINAL, TALL], 'e1')).toBe('Same in all variants');
    expect(words([ORIGINAL, TALL, OWN], 'e2')).toBe('Used by 2 of 3 variants');
    expect(words([ORIGINAL, TALL, OWN], 'e3')).toBe('Only this variant');
    expect(words([ORIGINAL, { ...TALL, isArchived: true }, OWN], 'e1')).toBe('Only this variant');
  });

  it('shows a change of the shared look in all that use it at once', () => {
    const doc = storedDoc();
    const settings = { ...doc.settings, themeId: 'ocean' as const };
    const themes = (id: string) => withOpenEdition([ORIGINAL, TALL, OWN], id, { ...doc, settings }).map(({ look }) => look.themeId);
    const before = ORIGINAL.look.themeId;
    expect(themes('e1')).toEqual(['ocean', 'ocean', before]);
    expect(themes('e3')).toEqual([before, before, 'ocean']);
  });
});
