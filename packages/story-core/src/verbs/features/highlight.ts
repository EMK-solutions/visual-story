import type { SpecFeature } from './types';

/** What is listed stands out, the rest goes dim. */
export const HIGHLIGHT: SpecFeature = {
  name: 'others: dim',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => snapshot.others === 'dim',
};
