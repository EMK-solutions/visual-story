import { everyItem } from '../../storyboard-spec';
import type { SpecFeature } from './types';

/** A smaller second line under the label of an item. */
export const CAPTION: SpecFeature = {
  name: 'caption',
  arrivesIn: 'KL4',
  isUsed: (snapshot) => everyItem(snapshot).some(({ caption }) => caption !== undefined),
};
