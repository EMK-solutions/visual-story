// @vitest-environment jsdom
import type { Project } from '@visual-flow/story-core';
import { withoutVoice } from '@visual-flow/story-core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { voiceDemo } from '../voice-demos';

const VOICED = voiceDemo('voice-clean-read');
const show = (project: Project) => render(createElement(StoryViewer, { project }));
const box = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Captions' });
const goTo = (seconds: number) => fireEvent.change(screen.getByRole('slider', { name: 'Time' }), { target: { value: String(seconds) } });

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('captions in the viewer', () => {
  it('are on at first with a voice, and mark the word being said', () => {
    show(VOICED);
    expect(box().checked).toBe(true);
    goTo(0.5);
    const band = screen.getByTestId('speech');
    expect(band.textContent).toBe('Can local AI power your photo and video library?');
    expect(band.querySelector('[data-current]')?.textContent).toBe('Can');
  });

  it('are off at first without a voice, and show the line without a mark when they are on', () => {
    show(withoutVoice(VOICED));
    expect(box().checked).toBe(false);
    expect(screen.queryByTestId('speech')).toBeNull();
    fireEvent.click(box());
    goTo(4);
    const band = screen.getByTestId('speech');
    expect(band.textContent).toBe('Can local AI power your photo and video library?');
    expect(band.querySelector('[data-current]')).toBeNull();
  });

  it('take no room when they are switched off', () => {
    show(VOICED);
    fireEvent.click(box());
    expect(screen.queryByTestId('speech')).toBeNull();
  });
});
