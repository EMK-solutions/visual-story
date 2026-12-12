import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const SIDES: SpecLayoutEntry = {
  name: 'sides',
  arrivesIn: 'KL5',
  picture: 'One element in the middle, what goes in on the left and what comes out on the right, with arrows in and out.',
  briefWords: ['what goes in and what comes out', 'inputs', 'outputs', 'feeds into'],
  reads: ['main', 'mainLook', 'columns', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  items: { min: 2 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-label' },
  examples: [],
};
