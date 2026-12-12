import { CAPTION } from './caption';
import { HEADERS } from './headers';
import { HIGHLIGHT } from './highlight';
import { NUMBERS } from './numbers';
import { STAT } from './stat';
import { STATUS } from './status';
import { SUB_BULLETS } from './sub-bullets';
import type { SpecFeature } from './types';

/** Every feature, in the order their issues are told. */
export const FEATURES: readonly SpecFeature[] = [CAPTION, STATUS, NUMBERS, STAT, HEADERS, HIGHLIGHT, SUB_BULLETS];
