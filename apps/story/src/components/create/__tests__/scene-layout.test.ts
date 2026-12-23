// @vitest-environment jsdom
import type { Staging } from '@visual-flow/story-core';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORY_FORMAT, type StoryFormat } from '@/lib/story-format';
import { SceneLayout } from '../SceneLayout';
import { sceneLayoutView } from '../scene-layout';

const LEFT_70: StoryFormat = { shape: '16:9', staging: { kind: 'beside', side: 'left', share: 70 } };
const onChange = vi.fn();
function Harness({ initial, format }: { initial?: Staging; format: StoryFormat }) {
  const [staging, setStaging] = useState(initial);
  const change = (next: Staging | undefined) => {
    onChange(next);
    setStaging(next);
  };
  return createElement(SceneLayout, { scene: { staging }, format, onChange: change });
}
const show = (format: StoryFormat, initial?: Staging) => render(createElement(Harness, { initial, format }));
const text = () => document.body.textContent ?? '';
const change = () => screen.getByRole('button', { name: 'Change layout' });
const cards = () => screen.getAllByRole<HTMLInputElement>('radio');
const titles = () => cards().map((item) => item.closest('label')?.textContent);
const chosen = () => cards().filter((item) => item.checked).map((item) => item.closest('label')?.textContent);

afterEach(() => {
  cleanup();
  onChange.mockClear();
});

describe('the layout of a scene', () => {
  it('is one line while closed', () => {
    show(DEFAULT_STORY_FORMAT);
    expect(text()).toBe('Layout: no speakeras the storyChange');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('offers the usual layout first and only once, Speaker only last', async () => {
    show(LEFT_70);
    await userEvent.setup().click(change());
    expect(titles()).toEqual(['As the story(speaker left)', 'No speaker', 'Speaker right', 'Speaker in the left corner', 'Speaker in the right corner', 'Speaker only']);
    expect(chosen()).toEqual(['As the story(speaker left)']);
  });

  it('keeps a choice at once, without a room of its own, stays open, and goes back to the story', async () => {
    const user = userEvent.setup();
    show(LEFT_70);
    await user.click(change());
    await user.click(screen.getByRole('radio', { name: 'Speaker right' }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: 'beside', side: 'right' });
    expect(sceneLayoutView({ staging: { kind: 'beside', side: 'right' } }, LEFT_70).staging).toEqual({ kind: 'beside', side: 'right', share: 70 });
    expect(chosen()).toEqual(['Speaker right']);
    expect(text()).toContain('Layout: speaker rightDone');
    await user.click(screen.getByRole('radio', { name: /^As the story/ }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(text()).toContain('Layout: speaker leftas the story');
  });

  it('says what is not used when the speaker fills the scene', () => {
    show(DEFAULT_STORY_FORMAT, { kind: 'speaker' });
    expect(text()).toContain('Layout: speaker only');
    expect(text()).toContain('Nothing is drawn, so "What the picture shows" is not used.');
  });

  it('names its own choice also when it is the usual layout, and *As the story* clears it', async () => {
    const user = userEvent.setup();
    show(LEFT_70, { kind: 'beside', side: 'left', share: 60 });
    expect(text()).toBe('Layout: speaker leftChange');
    await user.click(change());
    expect(titles().slice(0, 3)).toEqual(['As the story(speaker left)', 'No speaker', 'Speaker left']);
    expect(chosen()).toEqual(['Speaker left']);
    await user.click(screen.getByRole('radio', { name: /^As the story/ }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(titles()).not.toContain('Speaker left');
    expect(chosen()).toEqual(['As the story(speaker left)']);
  });

  it('is the fitted one after a change of shape', async () => {
    show({ shape: '9:16', staging: { kind: 'content' } }, { kind: 'beside', side: 'right' });
    expect(text()).toContain('Layout: speaker below');
    await userEvent.setup().click(change());
    expect(titles()).toEqual(['As the story(no speaker)', 'Speaker below', 'Speaker above', 'Speaker in the left corner', 'Speaker in the right corner', 'Speaker only']);
    expect(chosen()).toEqual(['Speaker below']);
  });

  it('opens and closes by keyboard, and Esc puts the focus on the button', async () => {
    const user = userEvent.setup();
    show(LEFT_70);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done with layout' }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: /^As the story/ }));
    await user.keyboard('{Escape}');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(document.activeElement).toBe(change());
  });
});
