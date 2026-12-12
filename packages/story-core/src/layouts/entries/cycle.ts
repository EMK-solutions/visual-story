import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const CYCLE: SpecLayoutEntry = {
  name: 'cycle',
  arrivesIn: 'KL5',
  picture: 'Elements on a circle, with an arrow from each to the next and from the last back to the first.',
  briefWords: ['cycle', 'loop', 'repeats', 'flywheel'],
  reads: ['items', 'lines', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 3, max: 8 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  examples: [],
};
