import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const TIMELINE: SpecLayoutEntry = {
  name: 'timeline',
  arrivesIn: 'KL5',
  picture: 'Stops at equal distances along one horizontal line, each with its caption above the line and its label below.',
  briefWords: ['timeline', 'roadmap', 'milestones', 'quarters', 'dates'],
  reads: ['items', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 2, max: 7 },
  defaults: { size: 'normal', reveal: 'one-by-one' },
  examples: [],
};
