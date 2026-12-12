import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const CYCLE: SpecLayoutEntry = {
  name: 'cycle',
  picture: 'Elements on a circle, with an arrow from each to the next and from the last back to the first.',
  briefWords: ['cycle', 'loop', 'repeats', 'flywheel'],
  reads: ['items', 'lines', ...SHARED_FIELDS],
  needsMain: false,
  // The rules are in `check`, which says what to do; a lower minimum keeps the general "needs items" for an empty one only.
  items: { min: 1, max: 8 },
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true },
  check: ({ snapshot, items }) => [
    ...(items.length > 0 && items.length < 3 ? ['a cycle needs at least three items; use sequence for two'] : []),
    ...(items.length > 8 ? [`a cycle takes at most eight items, not ${items.length}; use grid, or fewer items`] : []),
    ...(snapshot.main ? ['"main" does nothing in layout cycle; for something in the middle use ring'] : []),
  ],
  examples: [
    {
      brief: 'Plan, do, check, act as a loop.',
      spec: `### Key snapshot: loop
- layout: cycle
- items: Plan (clipboard-list), Do (play), Check (search), Act (rocket)
- say:
  - You plan.
  - You do.
  - You check.
  - You act, and plan again.`,
    },
  ],
};
