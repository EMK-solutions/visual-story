import { DATA_STORY_SAMPLE } from './data-story';
import { EDITORIAL_SAMPLE } from './editorial';
import type { SampleSource } from './types';

/** The sample pictures of the Storyboard studio: small stories of one still, drawn in the chosen theme and font. */

export type { SampleSource } from './types';
export { assembleSample, sampleProject } from './assemble';

export type SampleGroupId = 'colours' | 'business' | 'explainer' | 'other';

export interface SampleGroup {
  id: SampleGroupId;
  title: string;
  samples: readonly SampleSource[];
}

/** Every sample, as the sheet `/lab/samples` shows them. */
export const SAMPLE_GROUPS: readonly SampleGroup[] = [{ id: 'other', title: 'Editorial and Data story', samples: [EDITORIAL_SAMPLE, DATA_STORY_SAMPLE] }];
