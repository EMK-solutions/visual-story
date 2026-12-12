import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const SEQUENCE: SpecLayoutEntry = {
  name: 'sequence',
  arrivesIn: 'KL4',
  picture: 'Steps one after another, side by side or one under another, with an arrow from each to the next.',
  briefWords: ['steps', 'process', 'then', 'arrows', 'pipeline', 'numbered'],
  reads: ['items', 'widths', 'heights', 'direction', 'numbers', 'lines', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 2 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  examples: [],
};
