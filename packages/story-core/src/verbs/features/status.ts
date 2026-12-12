import { everyItem } from '../../storyboard-spec';
import type { SpecFeature } from './types';

/** How far an item is: a chip with a word, and with a flag when its tone warns. */
export const STATUS: SpecFeature = {
  name: 'status',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => everyItem(snapshot).some(({ status }) => status !== undefined),
};
