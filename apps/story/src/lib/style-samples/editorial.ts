import { at, words } from './shapes';
import type { SampleSource } from './types';

/** *Editorial*: one large statement, a small line over it and a short accent rule. */
export const EDITORIAL_SAMPLE: SampleSource = {
  id: 'style-editorial',
  title: 'Five of eight. Done.',
  elements: [
    words('kicker', 'October in one line', 'caption'),
    // No-break spaces: the line breaks after "eight." in every font.
    words('statement', 'Five\u00a0of\u00a0eight. Done.', 'title', { lines: 2 }),
    { id: 'rule', tone: 'accent', content: { kind: 'shape', shape: 'rect' }, look: { corners: 0, shadow: 'none' } },
  ],
  states: {
    kicker: at(110, 170, 900, 90),
    statement: at(110, 290, 1700, 560),
    rule: at(110, 900, 211, 14),
  },
};
