/** The three areas of the story app and their pages, for the left panel. No React: tests read it. */

export interface AreaPage {
  href: string;
  label: string;
}

export interface Area {
  label: 'Watch' | 'Make' | 'Review';
  pages: AreaPage[];
}

export const SITE_AREAS: Area[] = [
  { label: 'Watch', pages: [{ href: '/', label: 'Player' }] },
  {
    label: 'Make',
    pages: [
      { href: '/create', label: 'Storyboard studio' },
      { href: '/connect', label: 'Connect' },
      { href: '/lab', label: 'Script lab' },
      { href: '/lab/storyboard', label: 'Storyboard sheet' },
    ],
  },
  {
    label: 'Review',
    pages: [
      { href: '/review/frames', label: 'Key frames' },
      { href: '/lab/gallery', label: 'Patterns' },
    ],
  },
];

export const isDevelopment = (): boolean => process.env.NODE_ENV !== 'production';

/** The areas of this site: a hosted one has no pages under `/lab` and `/review`, which work with files of the repository. */
export const siteAreas = (hasLab: boolean = isDevelopment()): Area[] =>
  hasLab ? SITE_AREAS : SITE_AREAS.map((area) => ({ ...area, pages: area.pages.filter(({ href }) => !/^\/(lab|review)(\/|$)/.test(href)) })).filter(({ pages }) => pages.length > 0);

/**
 * Pages without the panel: drawn for a machine (the judge's stills), developer checks that measure or picture the
 * page, signing in, and the question whether an app may connect.
 */
const BARE = ['/lab/gallery/still', '/lab/measure', '/lab/drift', '/lab/samples', '/auth', '/oauth'];

/** Whether a page stands alone, without the app's panel. */
export const isBare = (pathname: string): boolean => BARE.some((bare) => pathname === bare || pathname.startsWith(`${bare}/`));
