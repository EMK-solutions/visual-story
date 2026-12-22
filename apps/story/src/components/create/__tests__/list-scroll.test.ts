import { describe, expect, it } from 'vitest';
import { scrollToShow } from '../list-scroll';

describe('scrollToShow', () => {
  const view = { scrollTop: 100, height: 200 };

  it('stays when the item is in sight', () => {
    expect(scrollToShow({ top: 150, height: 60 }, view)).toBe(100);
    expect(scrollToShow({ top: 104, height: 192 }, view)).toBe(100);
  });

  it('goes up to an item above, with room for its focus ring', () => {
    expect(scrollToShow({ top: 40, height: 60 }, view)).toBe(36);
    expect(scrollToShow({ top: 2, height: 60 }, view)).toBe(0);
  });

  it('goes down just far enough for an item below', () => {
    expect(scrollToShow({ top: 280, height: 60 }, view)).toBe(144);
  });

  it('shows the top of an item that is higher than the list', () => {
    expect(scrollToShow({ top: 150, height: 400 }, view)).toBe(146);
  });
});
