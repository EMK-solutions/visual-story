import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

export const TREE: SpecLayoutEntry = {
  name: 'tree',
  picture: 'One element at the top in the middle, the others in a row below, joined to it by elbow lines.',
  briefWords: ['org chart', 'reports to', 'hierarchy', 'breaks down into'],
  insteadUse: 'Two to six items below, one level.',
  reads: ['main', 'mainLook', 'items', 'lines', ...SHARED_FIELDS],
  needsMain: true,
  mainWord: 'the element at the top',
  // The rule is in `check`, which says what to do; a lower minimum keeps the general "needs items" for an empty one only.
  items: { min: 1, max: 6 },
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one', lines: true, mainLook: 'icon-label' },
  // Five cards or more side by side are narrow, so the icon stands over its label.
  itemLook: ({ items }) => (items.length >= 5 && items.every(({ icon }) => icon !== undefined) ? 'icon-top' : undefined),
  check: ({ items }) => (items.length === 1 ? ['a tree needs at least two items below main; use column for one'] : items.length > 6 ? [`a tree takes at most six items below main, not ${items.length}; use grid, or fewer items`] : []),
  examples: [
    {
      brief: 'The crew of the ship: the captain on top, the three who report to her below.',
      spec: `### Key snapshot: crew
- layout: tree
- main: Ruiz — Captain
- items: Ott — Engine, Bell — Deck, Kaya — Kitchen
- say:
  - Ott keeps the engine running.
  - Bell has the deck.
  - And Kaya cooks.`,
    },
  ],
};
