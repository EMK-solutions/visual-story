// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { createElement, type ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NotePopup } from '../NotePopup';

vi.mock('../NoteEditor', () => ({ NoteEditor: () => createElement('p', null, 'The note') }));

/** Window pixels of what the pop-up measures. */
const RECTS: Readonly<Record<string, DOMRect>> = {
  'review-room': new DOMRect(0, 0, 1000, 600),
  'review-picture': new DOMRect(0, 0, 1000, 562.5),
  'review-viewport': new DOMRect(400, 0, 600, 562.5),
};
/** The middle fifth. */
const BOX = { x: 0.4, y: 0.4, width: 0.2, height: 0.2 };

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return RECTS[this.className] ?? new DOMRect(0, 0, 0, 0);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Where the pop-up stands: 12 px right of its part. */
function leftOf(hasLayer: boolean): string {
  const props = { box: BOX, onDone: () => undefined, onLeave: () => undefined } as unknown as ComponentProps<typeof NotePopup>;
  const layer = hasLayer ? createElement('div', { className: 'review-viewport' }) : null;
  const picture = createElement('div', { className: 'review-room' }, createElement('div', { className: 'review-picture' }, layer));
  render(createElement('section', null, picture, createElement(NotePopup, props)));
  return screen.getByRole('group', { name: 'Note' }).style.left;
}

it('stands beside its part, measured where the animation shows', () => {
  expect(leftOf(true)).toBe('772px');
});

it('measures the picture while there is no layer', () => {
  expect(leftOf(false)).toBe('612px');
});

it('counts as the note as a whole, so that a new voice waits while Done has the focus', () => {
  leftOf(true);
  expect(screen.getByRole('button', { name: 'Done' }).closest('[data-note-editor]')).not.toBeNull();
});
