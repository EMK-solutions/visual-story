import { layoutOf } from '../storyboard-spec';
import type { ScriptElement } from './cards';
import type { Cast } from './spec-cast';

/** The line between the two columns of `compare`: the one element no spec writes. `bodyOf` names it in `divider`. */
export const DIVIDER_ID = 'compare-divider';

/** What a message calls it. */
export const DIVIDER_LABEL = 'the line between the columns';

/** The divider, when a picture of the story has a `compare`. One line for the whole story: it comes with the first beat of each comparison, stays from one to the next and leaves with the picture. */
export const dividerElements = ({ pictures }: Cast): ScriptElement[] =>
  pictures.flat().some(({ snapshot }) => layoutOf(snapshot) === 'compare') ? [{ id: DIVIDER_ID, content: { kind: 'shape', shape: 'line' }, tone: 'neutral' }] : [];
