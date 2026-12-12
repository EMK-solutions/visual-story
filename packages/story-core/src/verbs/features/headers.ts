import type { SpecFeature } from './types';

/** One heading per column, or per row of a grid. */
export const HEADERS: SpecFeature = {
  name: 'headers',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => (snapshot.headers?.length ?? 0) > 0,
};
