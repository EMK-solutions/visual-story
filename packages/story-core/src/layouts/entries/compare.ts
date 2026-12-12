import { SHARED_FIELDS, type SpecLayoutEntry } from '../types';

const SIDES = 2;

export const COMPARE: SpecLayoutEntry = {
  name: 'compare',
  picture: 'Two columns with a heading each and a line between them; the left one comes first.',
  briefWords: ['before and after', 'vs', 'compared with', 'pros and cons', 'old way / new way'],
  insteadUse: 'Three columns: columns with `headers`.',
  reads: ['columns', 'headers', 'widths', ...SHARED_FIELDS],
  needsMain: false,
  items: { min: 2 },
  isList: true,
  isTiled: true,
  defaults: { size: 'normal', reveal: 'one-by-one' },
  tracks: () => ({ columns: { word: 'column', names: ['the left column', 'the right column'], count: SIDES } }),
  check({ snapshot: { columns = [], headers = [] } }) {
    if (columns.length !== SIDES) return ['compare has two columns; use columns with headers for three'];
    if (headers.length !== SIDES) return ['compare needs two headers, like headers: Before, After'];
    return columns.some((side) => side.length === 0) ? ['compare needs items on both sides'] : [];
  },
  examples: [
    {
      brief: 'Train vs plane for our trip.',
      spec: `### Key snapshot: trip
- layout: compare
- headers: Train, Plane
- columns: Room to work, No queues | Two hours faster
- say:
  - On the train you can work.
  - And nobody queues.
  - But the plane is two hours faster.`,
    },
  ],
};
