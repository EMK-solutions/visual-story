import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const TREE: SpecLayoutEntry = {
  name: 'tree',
  arrivesIn: 'KL5',
  picture: 'One element at the top in the middle, the others in a row below, joined to it by elbow lines.',
  briefWords: ['org chart', 'reports to', 'hierarchy', 'breaks down into'],
  reads: ['main', 'mainLook', 'items', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  items: { min: 2, max: 6 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-label' },
  examples: [],
};
