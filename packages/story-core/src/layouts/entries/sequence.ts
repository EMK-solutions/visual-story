import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

const MIN_STEPS = 2;
/** `widths` of a column of steps: the list, and the empty side. */
const SIDES = 2;

export const SEQUENCE: SpecLayoutEntry = {
  name: 'sequence',
  picture: 'Steps one after another, side by side or one under another, with an arrow from each to the next.',
  briefWords: ['steps', 'process', 'then', 'arrows', 'pipeline', 'numbered'],
  reads: ['items', 'widths', 'heights', 'direction', 'numbers', 'lines', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: MIN_STEPS },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  tracks: ({ direction, items }) => (direction === 'down' ? { columns: { word: 'share', names: ['the list', 'the empty side'], count: SIDES } } : { columns: { word: 'step', names: items.map(({ label }) => label), count: items.length } }),
  check: ({ snapshot }) => [
    ...(snapshot.heights && snapshot.direction !== 'down' ? ['"heights" does nothing in a sequence across; use direction: down, or leave it out'] : []),
    ...(snapshot.heights && snapshot.direction === 'down' ? ['"heights" does nothing in a sequence down; the steps are as high as they are, so leave it out'] : []),
  ],
  examples: [
    {
      brief: 'Four steps with arrows, and a column of five steps on the left.',
      spec: `### Key snapshot: parcel
- layout: sequence
- items: Order placed (shopping-cart), Packed (package), On the truck (truck), At your door (house)
- look: icon-top
- say:
  - It starts with your order.
  - We pack it at the warehouse.
  - Then it goes on the truck.
  - And it arrives at your door.
### Key snapshot: enrolling
- layout: sequence
- direction: down · widths: 40%, 60%
- items: Create an account, Pick your course, Upload your documents, Pay the fee, Confirm by email
- say:
  - First you create an account.
  - Then pick your course.
  - Upload your documents.
  - Pay the fee.
  - And confirm by email.`,
    },
  ],
};
