import { describe, expect, it } from 'vitest';
import { SITE_AREAS, currentPage, showsBar } from '../site-areas';

describe('site areas', () => {
  it('finds the page of a path by its longest href', () => {
    expect(currentPage('/')).toBe('/');
    expect(currentPage('/lab')).toBe('/lab');
    expect(currentPage('/lab/storyboard')).toBe('/lab/storyboard');
    expect(currentPage('/lab/gallery')).toBe('/lab/gallery');
    expect(currentPage('/review/frames')).toBe('/review/frames');
    expect(currentPage('/create')).toBe('/create');
    expect(currentPage('/elsewhere')).toBeNull();
  });

  it('opens Make with the Storyboard studio', () => {
    const make = SITE_AREAS.find((area) => area.label === 'Make');
    expect(make?.pages[0]).toEqual({ href: '/create', label: 'Storyboard studio' });
  });

  it('draws no bar on the judge still page', () => {
    expect(showsBar('/lab/gallery/still')).toBe(false);
    expect(showsBar('/lab/gallery')).toBe(true);
  });

  it('draws no bar on the home page, which has the left panel', () => {
    expect(showsBar('/')).toBe(false);
    expect(showsBar('/create')).toBe(true);
  });
});
