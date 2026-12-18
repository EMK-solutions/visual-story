// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoryViewer } from '../StoryViewer';
import { voiceDemo } from '../voice-demos';

const VOICED = voiceDemo('voice-clean-read');
const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Project font' });
const stage = () => screen.getAllByTestId('stage')[0] as HTMLElement;
const time = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Time' }).value;

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('the font picker in the viewer', () => {
  it('redraws the stage in the chosen font and back in the project font', () => {
    render(createElement(StoryViewer, { project: VOICED, frames: { origins: new Map() } }));
    expect(stage().style.fontFamily).toContain('Inter Variable');
    fireEvent.change(select(), { target: { value: 'lora' } });
    expect(stage().style.fontFamily).toContain('Lora Variable');
    fireEvent.change(select(), { target: { value: '' } });
    expect(stage().style.fontFamily).toContain('Inter Variable');
  });

  it('does not step the story on arrow keys in the picker', () => {
    render(createElement(StoryViewer, { project: VOICED, frames: { origins: new Map() } }));
    const before = time();
    fireEvent.keyDown(select(), { key: 'ArrowRight' });
    expect(time()).toBe(before);
  });

  it('has no picker without frames', () => {
    render(createElement(StoryViewer, { project: VOICED }));
    expect(screen.queryByTestId('font-picker')).toBeNull();
  });
});
