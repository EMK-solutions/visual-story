import type { SpecFeature } from './types';

/** A badge on every item with its place in the list. */
export const NUMBERS: SpecFeature = {
  name: 'numbers',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => snapshot.numbers === true,
};
