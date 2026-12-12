import type { SpecFeature } from './types';

/** A label that is a number, large, with its caption below. */
export const STAT: SpecFeature = {
  name: 'look: stat',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => snapshot.look === 'stat' || snapshot.mainLook === 'stat',
};
