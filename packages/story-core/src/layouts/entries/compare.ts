import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const COMPARE: SpecLayoutEntry = {
  name: 'compare',
  arrivesIn: 'KL5',
  picture: 'Two columns with a heading each and a line between them; the left one comes first.',
  briefWords: ['before and after', 'vs', 'compared with', 'pros and cons', 'old way / new way'],
  reads: ['columns', 'headers', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 2 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [],
};
