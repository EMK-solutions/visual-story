// @vitest-environment jsdom
import { withoutVoice } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PLAYER_PART } from '../player-keys';
import { StoryViewer } from '../StoryViewer';
import { voiceDemo } from '../voice-demos';

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The player with a list, as on the home page, and controls beside it, as in the left panel. */
function show(marked: boolean): void {
  const viewer = createElement(StoryViewer, { project: withoutVoice(voiceDemo('voice-clean-read')) });
  const part = createElement('div', { id: 'part', ...(marked ? PLAYER_PART : {}) }, createElement('button', null, 'A story'), viewer);
  render(createElement('div', null, createElement('button', null, 'Log out'), createElement('a', { href: '/lab' }, 'Script lab'), part));
}

/** Presses Space, and says whether the player took it. */
const taken = (target: Element): boolean => !fireEvent.keyDown(target, { key: ' ' });

it('Space on a control beside the player belongs to the control', () => {
  show(true);
  expect(taken(screen.getByRole('button', { name: 'Log out' }))).toBe(false);
  expect(taken(screen.getByRole('link', { name: 'Script lab' }))).toBe(false);
  expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
});

it('Space plays from the page and from the list of stories', () => {
  show(true);
  expect(taken(document.body)).toBe(true);
  expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  expect(taken(screen.getByRole('button', { name: 'A story' }))).toBe(true);
  expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
});

it('leaves a key alone that a menu has used', () => {
  show(true);
  const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
  event.preventDefault();
  document.body.dispatchEvent(event);
  expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
});

it('changes nothing on a page without a marked part', () => {
  show(false);
  expect(taken(screen.getByRole('button', { name: 'Log out' }))).toBe(true);
});
