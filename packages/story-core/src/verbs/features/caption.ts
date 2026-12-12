import { everyItem } from '../../storyboard-spec';
import { boxIssues } from './marks';
import type { SpecFeature } from './types';

const MOST_LETTERS = 40;

/** A smaller second line under the label of an item. */
export const CAPTION: SpecFeature = {
  name: 'caption',
  isUsed: (snapshot) => everyItem(snapshot).some(({ caption }) => caption !== undefined),
  issues: (picture, _before, all) => [
    ...everyItem(picture.snapshot).flatMap(({ label, caption = '' }) => {
      const letters = [...caption].length;
      return letters > MOST_LETTERS ? [`the caption of "${label}" has ${letters} letters, at most ${MOST_LETTERS}; shorten it or say it`] : [];
    }),
    ...boxIssues(picture, 'caption', all),
  ],
};
