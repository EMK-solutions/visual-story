// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scrollToFrame } from '../block-links';

const original = HTMLElement.prototype.scrollIntoView;
const scrollIntoView = vi.fn();

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  HTMLElement.prototype.scrollIntoView = original;
  scrollIntoView.mockClear();
  document.body.innerHTML = '';
});

describe('scrollToFrame', () => {
  it('scrolls the element of that frame only, and says so', () => {
    document.body.innerHTML = '<ul><li data-snapshot-id="p1"></li><li data-snapshot-id="p2"></li></ul>';
    expect(scrollToFrame('p2')).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'center' });
    expect(scrollIntoView.mock.contexts[0]).toBe(document.querySelectorAll('li')[1]);
  });

  it('says false for a frame not on the page', () => {
    document.body.innerHTML = '<li data-snapshot-id="p1"></li>';
    expect(scrollToFrame('p9')).toBe(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('finds an id with a quote without a selector error', () => {
    const item = document.createElement('li');
    item.dataset.snapshotId = 'a"b';
    document.body.append(item);
    expect(scrollToFrame('a"b')).toBe(true);
  });
});
