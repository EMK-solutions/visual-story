// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewFrame } from '../ReviewFrame';
import { sheetOfVersion, storyboardView } from '../storyboard-view';
import { resetReviewChoices } from '../use-review-choices';
import { useReviewPlayback } from '../use-review-playback';
import { PARCEL_ANSWER, PARCEL_PROJECT } from './parcel-versions';

const PROJECT = PARCEL_PROJECT as Project;
const FRAMES = storyboardView(PROJECT, sheetOfVersion(PROJECT, PARCEL_ANSWER)).scenes.flatMap((scene) => scene.frames);
const [first, second] = FRAMES.map((frame) => `${frame.label} ${frame.title}`);

function Host({ popup }: { popup?: ReactNode }) {
  const [isEnlarged, setEnlarged] = useState(false);
  const playback = useReviewPlayback(PROJECT);
  return createElement(ReviewFrame, { frames: FRAMES, playback, isEnlarged, onEnlarge: setEnlarged, popup, headAction: popup && createElement('button', { type: 'button' }, 'Action') }, createElement('span', { 'data-testid': 'over' }));
}

beforeEach(() => {
  resetReviewChoices();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(popup?: ReactNode) {
  render(createElement(Host, { popup }));
  return userEvent.setup();
}
const button = (name: string) => screen.getByRole('button', { name });
const title = () => screen.getByRole('heading').textContent;

describe('ReviewFrame', () => {
  it('shows the first frame with its title, caption and stage', () => {
    show();
    expect(screen.getByRole('region', { name: 'Frame' })).toBeDefined();
    expect(title()).toBe(first);
    expect(screen.getByTestId('speech').textContent).not.toBe('');
    expect(within(screen.getByRole('img', { name: `Frame ${first}` })).getByTestId('stage')).toBeDefined();
  });

  it('reads Pause while it plays, and Play again after', async () => {
    const user = show();
    await user.click(button('Play'));
    await user.click(button('Pause'));
    expect(button('Play')).toBeDefined();
  });

  it('names the frames on the dots of the time line, marks the current one and picks', async () => {
    const user = show();
    expect(button(`Go to frame ${first}`).getAttribute('aria-current')).toBe('true');
    await user.click(button(`Go to frame ${second}`));
    expect(title()).toBe(second);
    expect(button(`Go to frame ${second}`).getAttribute('aria-current')).toBe('true');
    expect(button(`Go to frame ${first}`).getAttribute('aria-current')).toBeNull();
  });

  it('hides the captions, and greys them out with Motion only', async () => {
    const user = show();
    const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
    expect(box('Captions').checked).toBe(true);
    await user.click(box('Captions'));
    expect(screen.queryByTestId('speech')).toBeNull();
    await user.click(box('Captions'));
    await user.click(button('Motion only'));
    expect(box('Captions').disabled).toBe(true);
    expect(screen.getByTestId('speech').textContent).toBe('');
  });

  it('covers the scenes chosen, with the dots of those scenes only', async () => {
    const user = show();
    const dots = () => screen.getAllByRole('button', { name: /^Go to frame / }).length;
    expect(dots()).toBe(4);
    await user.click(button('This scene'));
    expect(dots()).toBe(2);
    expect(screen.getByRole<HTMLInputElement>('slider').max).not.toBe('');
    await user.click(button('Next frame'));
    await user.click(button('Next frame'));
    expect(title()?.startsWith('2.1 ')).toBe(true);
    expect(button(`Go to frame ${title()}`).style.left).toBe('0%');
    expect(screen.queryByRole('button', { name: `Go to frame ${first}` })).toBeNull();
    await user.click(button('With neighbours'));
    expect(dots()).toBe(4);
  });

  it('draws its children over the picture, beside the image', () => {
    show();
    const over = screen.getByTestId('over');
    expect(over.parentElement?.className).toBe('review-picture');
    expect(screen.getByRole('img').parentElement).toBe(over.parentElement);
  });

  it('enlarges with the same stage, the focus on Play and Tab kept inside', async () => {
    const user = show();
    const stage = screen.getByTestId('stage');
    await user.click(button('Enlarge'));
    expect(screen.getByRole('dialog', { name: 'Frame, enlarged' })).toBeDefined();
    expect(screen.getByTestId('stage')).toBe(stage);
    expect(document.activeElement).toBe(button('Play'));
    button('With neighbours').focus();
    await user.tab();
    expect(document.activeElement).toBe(button('Close'));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(button('With neighbours'));
    await user.click(button('Close'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has the pop-up in the section but not in the room of the picture, with Tab kept inside', async () => {
    const user = show(createElement('button', { type: 'button' }, 'In the pop-up'));
    await user.click(button('Enlarge'));
    const inPopup = button('In the pop-up');
    expect(inPopup.closest('section')).toBe(screen.getByRole('dialog'));
    expect(inPopup.closest('.review-room')).toBeNull();
    button('With neighbours').focus();
    const reached: (string | null | undefined)[] = [];
    for (let count = 0; count < 3; count += 1) {
      await user.tab();
      reached.push(document.activeElement?.textContent);
    }
    expect(reached).toEqual(['Action', '✕ Close', 'In the pop-up']);
  });

  it('makes the rest of the page inert while enlarged, and leaves what was inert before', async () => {
    const outside = document.body.appendChild(document.createElement('nav'));
    const already = document.body.appendChild(document.createElement('div'));
    already.setAttribute('inert', '');
    const user = show();
    await user.click(button('Enlarge'));
    expect(outside.hasAttribute('inert')).toBe(true);
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull();
    await user.click(button('Close'));
    expect(outside.hasAttribute('inert')).toBe(false);
    expect(already.hasAttribute('inert')).toBe(true);
    outside.remove();
    already.remove();
  });
});
