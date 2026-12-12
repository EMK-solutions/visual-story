import { layoutOf, type SpecItem, type SpecKeySnapshot } from '../../storyboard-spec';
import type { SpecFeature } from './types';

/** Layouts whose headers this file checks. Another one that reads them says itself what it needs. */
const HEADED: ReadonlySet<string | undefined> = new Set(['columns', 'grid']);

/** What an item can have and a header can't. */
const EXTRAS = [['icon', 'icon'], ['tone', 'tone'], ['status', 'status'], ['caption', 'caption'], ['subItems', 'sub-items']] as const satisfies ReadonlyArray<readonly [keyof SpecItem, string]>;

const extrasOf = (header: SpecItem): string[] => EXTRAS.filter(([key]) => (key === 'subItems' ? (header.subItems?.length ?? 0) > 0 : header[key] !== undefined)).map(([, word]) => word);

/** One header for each column, or for each row of a grid. */
function countIssues(snapshot: SpecKeySnapshot): string[] {
  const { headers = [], columns, rows } = snapshot;
  const layout = layoutOf(snapshot);
  if (headers.length === 0 || !HEADED.has(layout)) return [];
  if (layout === 'grid' && !rows) return ['headers of a grid name its rows; write the items as rows: … | …, or leave headers out'];
  const [word, count] = layout === 'grid' ? ['row', rows?.length ?? 0] : ['column', columns?.length ?? 1];
  return headers.length === count ? [] : [`headers: ${headers.length} for ${count} ${word}${count === 1 ? '' : 's'}; give one per ${word}`];
}

/** One heading per column, or per row of a grid. */
export const HEADERS: SpecFeature = {
  name: 'headers',
  isUsed: (snapshot) => (snapshot.headers?.length ?? 0) > 0,
  issues: ({ snapshot }) => [
    ...countIssues(snapshot),
    ...(snapshot.headers ?? []).flatMap((header) => {
      const extras = extrasOf(header);
      return extras.length > 0 ? [`the header "${header.label}" is a label alone; leave out its ${extras.join(' and ')}`] : [];
    }),
  ],
  tidy: (snapshot) => (snapshot.headers?.some((header) => extrasOf(header).length > 0) ? { ...snapshot, headers: snapshot.headers.map(({ label }) => ({ label })) } : snapshot),
};
