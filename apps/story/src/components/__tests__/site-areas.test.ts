import { describe, expect, it } from 'vitest';
import { SITE_AREAS, isBare, siteAreas } from '../site-areas';

describe('site areas', () => {
  it('opens Make with the Storyboard studio', () => {
    const make = SITE_AREAS.find((area) => area.label === 'Make');
    expect(make?.pages[0]).toEqual({ href: '/create', label: 'Storyboard studio' });
    expect(make?.pages[1]).toEqual({ href: '/connect', label: 'Connect' });
  });

  it('leaves the pages of the lab and the review out on a hosted site', () => {
    const hrefs = siteAreas(false).flatMap((area) => area.pages.map((page) => page.href));
    expect(hrefs).toEqual(['/', '/create', '/connect']);
    expect(siteAreas(true)).toEqual(SITE_AREAS);
  });

  it('puts the panel on every page of the areas', () => {
    const hrefs = SITE_AREAS.flatMap((area) => area.pages.map((page) => page.href));
    expect(hrefs.filter(isBare)).toEqual([]);
    expect(isBare('/usage')).toBe(false);
  });

  it('leaves the judge stills, the developer checks, signing in and connecting an app without it', () => {
    for (const path of ['/lab/gallery/still', '/lab/measure', '/lab/drift', '/lab/samples', '/auth/login', '/auth/error', '/oauth/consent']) {
      expect(isBare(path)).toBe(true);
    }
  });
});
