import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

const MIN_STEPS = 2;
/** `widths` of a column of steps: the list, and the empty side. */
const SIDES = 2;

export const SEQUENCE: SpecLayoutEntry = {
  name: 'sequence',
  picture: 'Steps side by side or one under another, with an arrow from each to the next.',
  insteadUse: 'Up to about five steps across, six down. With icons: `look` "icon-top" across, "icon-label" down. For a list in no order, use column.',
  briefWords: ['steps', 'process', 'flow', 'arrows', 'pipeline', 'numbered'],
  reads: ['items', 'widths', 'direction', 'numbers', 'lines', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: MIN_STEPS },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  // Side by side a step is narrow, so the icon stands over its label.
  itemLook: ({ direction, items }) => (direction !== 'down' && items.every(({ icon }) => icon !== undefined) ? 'icon-top' : undefined),
  tracks: ({ direction, items }) => (direction === 'down' ? { columns: { word: 'share', names: ['the list', 'the empty side'], count: SIDES } } : { columns: { word: 'step', names: items.map(({ label }) => label), count: items.length } }),
  examples: [
    {
      brief: 'Three steps from left to right with arrows between them.',
      spec: `### Key snapshot: article
- layout: sequence
- items: Write (pen), Review (search), Publish (send)
- say:
  - You write it.
  - Someone reviews it.
  - And it goes live.`,
    },
    {
      brief: 'Five numbered steps from top to bottom, on the left.',
      spec: `### Key snapshot: coffee
- layout: sequence
- direction: down · numbers: yes
- items: Boil the water, Grind the beans, Rinse the filter, Pour slowly, Wait a minute
- widths: 40%, 60%
- say:
  - Boil the water.
  - Grind the beans.
  - Rinse the filter.
  - Pour slowly.
  - And wait a minute.`,
    },
  ],
};
