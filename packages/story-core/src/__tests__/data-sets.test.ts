import { describe, expect, it } from 'vitest';
import { DATA_SETS, dataSetSchema, getDataSet } from '../fixtures/data-sets';

const SET = {
  id: 'market-entry',
  title: 'Market entry',
  note: 'Invented figures.',
  isSample: true,
  columns: [
    { name: 'country', type: 'text' },
    { name: 'year', type: 'year' },
  ],
  rows: [
    { country: 'France', year: 2019 },
    { country: 'Spain', year: null },
  ],
};

describe('data sets', () => {
  it('parses every registered set, with unique ids', () => {
    const ids = DATA_SETS.map((set) => set.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const set of DATA_SETS) {
      expect(dataSetSchema.safeParse(set).success).toBe(true);
      expect(getDataSet(set.id)).toBe(set);
    }
  });

  it('accepts a small sample set with a missing value', () => {
    expect(dataSetSchema.safeParse(SET).success).toBe(true);
  });

  it.each([
    ['not marked as a sample', { ...SET, isSample: false }],
    ['an id that is not kebab-case', { ...SET, id: 'Market Entry' }],
    ['a row with an unknown column', { ...SET, rows: [{ country: 'France', size: 1 }] }],
    ['a number in a text column', { ...SET, rows: [{ country: 5 }] }],
    ['text in a number column', { ...SET, rows: [{ year: 'soon' }] }],
    ['a repeated column name', { ...SET, columns: [SET.columns[0], SET.columns[0]] }],
    ['no rows', { ...SET, rows: [] }],
  ])('rejects %s', (_label, value) => {
    expect(dataSetSchema.safeParse(value).success).toBe(false);
  });
});
