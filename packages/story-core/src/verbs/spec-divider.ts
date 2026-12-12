import type { ScriptElement } from './cards';
import type { Cast } from './spec-cast';

/** The line between the two columns of `compare`: the one element no spec writes. `bodyOf` names it in `divider`. */
export const DIVIDER_ID = 'compare-divider';

/** What a message calls it. */
export const DIVIDER_LABEL = 'the line between the columns';

/** The divider, when a picture of the story has one. Not built yet (KL5.5): none. */
export const dividerElements: (cast: Cast) => ScriptElement[] = () => [];
