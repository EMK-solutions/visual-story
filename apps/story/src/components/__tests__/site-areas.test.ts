import { describe, expect, it } from 'vitest';
import { currentPage, showsBar } from '../site-areas';

describe('site areas', () => {
  it('finds the page of a path by its longest href', () => {
    expect(currentPage('/')).toBe('/');
    expect(currentPage('/lab')).toBe('/lab');
    expect(currentPage('/lab/storyboard')).toBe('/lab/storyboard');
    expect(currentPage('/lab/gallery')).toBe('/lab/gallery');
    expect(currentPage('/review/frames')).toBe('/review/frames');
    expect(currentPage('/elsewhere')).toBeNull();
  });

  it('draws no bar on the judge still page', () => {
    expect(showsBar('/lab/gallery/still')).toBe(false);
    expect(showsBar('/lab/gallery')).toBe(true);
  });
});
