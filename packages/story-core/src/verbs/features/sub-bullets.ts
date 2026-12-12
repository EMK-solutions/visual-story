import { bodyItems } from '../../storyboard-spec';
import type { SpecFeature } from './types';

/**
 * Sub-items with `look: text` in a list: smaller points under their item. It has no
 * `arrivesIn`, as it brings no new word: until KL5 the checker answers such sub-items
 * with the looks that can hold them (`subItemIssues`).
 */
export const SUB_BULLETS: SpecFeature = {
  name: 'sub-items with look: text',
  isUsed: (snapshot) => snapshot.look === 'text' && bodyItems(snapshot).some(({ subItems }) => (subItems?.length ?? 0) > 0),
};
