/** The three areas of the story app and their pages, for the top bar and the left panel. No React: tests read it. */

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

/** Pages drawn for a machine (the judge's stills): no bar. */
const BARE = ['/lab/gallery/still'];

/** Pages with the left panel (`HomePanel`), which holds the same areas. */
const WITH_PANEL: readonly string[] = ['/'];

/** Whether the top bar is on a page. */
export const showsBar = (pathname: string): boolean =>
  !WITH_PANEL.includes(pathname) && !BARE.some((bare) => pathname === bare || pathname.startsWith(`${bare}/`));

/** The page of the bar that a path belongs to: the longest matching href. */
export function currentPage(pathname: string): string | null {
  const hrefs = SITE_AREAS.flatMap((area) => area.pages.map((page) => page.href));
  const matches = hrefs.filter((href) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}
