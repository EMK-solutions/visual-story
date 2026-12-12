import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

const MOST_A_SIDE = 5;

export const SIDES: SpecLayoutEntry = {
  name: 'sides',
  picture: 'One element in the middle, what goes in on the left and what comes out on the right, with arrows in and out.',
  briefWords: ['what goes in and what comes out', 'inputs', 'outputs', 'feeds into'],
  insteadUse: '`columns` are inputs, then outputs, one to five each. Say lines: inputs, main, outputs.',
  reads: ['main', 'mainLook', 'columns', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  mainWord: 'the element in the middle',
  // The rule is in `check`, which says what to write.
  items: { min: 0 },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-label' },
  check({ snapshot: { columns = [] } }) {
    if (columns.length !== 2 || columns.some((side) => side.length === 0)) return ['sides needs columns: inputs | outputs'];
    const most = Math.max(...columns.map((side) => side.length));
    return most > MOST_A_SIDE ? [`sides takes at most five items a side, not ${most}; use fewer, or a box that holds some of them`] : [];
  },
  examples: [
    {
      brief: 'What goes into the bakery and what comes out.',
      spec: `### Key snapshot: bakery
- layout: sides
- main: Bakery (store)
- columns: Flour (wheat), Milk (milk) | Bread (croissant)
- say:
  - Flour goes in.
  - So does milk.
  - The bakery works all night.
  - And out comes bread.`,
    },
  ],
};
