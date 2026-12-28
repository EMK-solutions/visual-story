import type { StylePresetId } from '@/lib/guide-presets';
import { BUSINESS_SAMPLE } from './business';
import { DATA_STORY_SAMPLE } from './data-story';
import { EDITORIAL_SAMPLE } from './editorial';
import { EXPLAINER_SAMPLE } from './explainer';
import { FREESTYLE_SAMPLE } from './freestyle';
import { MONEY_FLOW_SAMPLE } from './money-flow';
import { BIG_NUMBER_SAMPLE } from './spares/big-number';
import { DAY_RINGS_SAMPLE } from './spares/day-rings';
import { LAUNCH_PLAN_SAMPLE } from './spares/launch-plan';
import type { SampleSource } from './types';
import { WORDS_AND_TONES_SAMPLE } from './words-and-tones';

/** The sample pictures of the Storyboard studio: small stories of one still, drawn in the chosen theme and font. */

export type { SampleSource } from './types';
export { assembleSample, sampleProject } from './assemble';

/** The two pictures of *Colours*: words on the stage and on a card, and all six tones at work. */
export const COLOUR_SAMPLES: readonly [SampleSource, SampleSource] = [WORDS_AND_TONES_SAMPLE, MONEY_FLOW_SAMPLE];

/** The picture of each style preset. */
export const STYLE_SAMPLES: Readonly<Record<StylePresetId, SampleSource>> = {
  business: BUSINESS_SAMPLE,
  explainer: EXPLAINER_SAMPLE,
  editorial: EDITORIAL_SAMPLE,
  'data-story': DATA_STORY_SAMPLE,
  freestyle: FREESTYLE_SAMPLE,
};

/** Good pictures kept in reserve (the product owner, 2026-12-22): shown on `/lab/samples` only. */
const SPARE_SAMPLES: readonly SampleSource[] = [DAY_RINGS_SAMPLE, BIG_NUMBER_SAMPLE, LAUNCH_PLAN_SAMPLE];

export type SampleGroupId = 'colours' | 'styles' | 'spares';

export interface SampleGroup {
  id: SampleGroupId;
  title: string;
  samples: readonly SampleSource[];
}

/** Every sample, as the sheet `/lab/samples` shows them. */
export const SAMPLE_GROUPS: readonly SampleGroup[] = [
  { id: 'colours', title: 'Colours', samples: COLOUR_SAMPLES },
  { id: 'styles', title: 'Style', samples: Object.values(STYLE_SAMPLES) },
  { id: 'spares', title: 'Spare pictures', samples: SPARE_SAMPLES },
];
