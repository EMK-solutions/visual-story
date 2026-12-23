import { describe, expect, it } from 'vitest';
import { copyProblem, editionStanding, suggestedName } from '../edition-words';
import { ORIGINAL } from './fake-api';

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
    expect(editionStanding(ORIGINAL, 0)).toBe('up to date');
    expect(editionStanding(ORIGINAL, 1)).toBe('1 scene out of date');
    expect(editionStanding({ keyFramesId: null }, null)).toBe('no key frames yet');
  });
});
