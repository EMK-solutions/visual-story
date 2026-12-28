import { describe, expect, it } from 'vitest';
import { versionNameIn } from '../version-names';

describe('versionNameIn', () => {
  it('counts the versions of a variant from v1, whatever their ids are', () => {
    const nameOf = versionNameIn([{ id: 'v3' }, { id: 'v4' }, { id: 'v7' }]);
    expect(['v3', 'v4', 'v7'].map(nameOf)).toEqual(['v1', 'v2', 'v3']);
  });

  it('leaves an id of another variant as it is', () => {
    expect(versionNameIn([{ id: 'v3' }])('v9')).toBe('v9');
  });
});
