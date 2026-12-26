// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORY_FORMAT, type StoryFormat } from '@/lib/story-format';
import { FormatSection } from '../FormatSection';

let latest: StoryFormat = DEFAULT_STORY_FORMAT;
function Harness({ initial }: { initial: StoryFormat }) {
  const [format, setFormat] = useState(initial);
  const [isOpen, setOpen] = useState(false);
  latest = format;
  return createElement(FormatSection, { format, onChange: setFormat, isOpen, onToggle: () => setOpen(!isOpen) });
}
const show = async (initial: StoryFormat = DEFAULT_STORY_FORMAT) => {
  const user = userEvent.setup();
  render(createElement(Harness, { initial }));
  return { user, open: () => user.click(screen.getByRole('button', { name: 'Change format' })) };
};
const radio = (name: RegExp | string) => screen.getByRole<HTMLInputElement>('radio', { name });
const names = (group: string) => within(screen.getByRole('group', { name: group })).getAllByRole<HTMLInputElement>('radio').map((item) => item.closest('label')?.textContent);
const LEFT_70: StoryFormat = { shape: '16:9', staging: { kind: 'beside', side: 'left', share: 70 } };

// user-event finds the radios of a group with CSS.escape, which jsdom lacks.
beforeEach(() => vi.stubGlobal('CSS', { escape: String }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Format', () => {
  it('shows the usual layout as a picture with its sentence while closed', async () => {
    await show(LEFT_70);
    const section = screen.getByRole('region', { name: 'Format: 16:9, speaker left' });
    expect(section.querySelectorAll('svg[data-layout="beside"]')).toHaveLength(1);
    expect(section.textContent).toContain('The speaker is on the left. The animation has 70% of the width.');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('offers both shapes and the layouts of this one; no Speaker only', async () => {
    const { open } = await show();
    await open();
    expect(names('Shape')).toEqual(['Wide 16:9 For screens and presentations', 'Tall 9:16 For phones']);
    expect(names('Speaker')).toEqual(['No speaker', 'Speaker left', 'Speaker right', 'Speaker in the left corner', 'Speaker in the right corner']);
    expect(radio('No speaker').checked).toBe(true);
    expect(document.body.textContent).toContain('A scene can have another layout: set it under Script.');
  });

  it('asks for the room only where the picture is shared, and keeps it on the other side', async () => {
    const { user, open } = await show();
    await open();
    expect(screen.queryByRole('group', { name: 'Room for the animation' })).toBeNull();
    await user.click(radio('Speaker left'));
    expect(names('Room for the animation')).toEqual(['60%', '70%']);
    expect(radio('60%').checked).toBe(true);
    await user.click(radio('70%'));
    expect(latest).toEqual(LEFT_70);
    await user.click(radio('Speaker right'));
    expect(latest.staging).toEqual({ kind: 'beside', side: 'right', share: 70 });
    await user.click(radio('60%'));
    expect(latest.staging).toEqual({ kind: 'beside', side: 'right' });
    await user.click(radio('Speaker in the left corner'));
    expect(screen.queryByRole('group', { name: 'Room for the animation' })).toBeNull();
  });

  it('gives the old layout again after 9:16 and back', async () => {
    const { user, open } = await show(LEFT_70);
    await open();
    await user.click(radio(/Tall 9:16/));
    expect(latest).toEqual({ ...LEFT_70, shape: '9:16' });
    expect(screen.getByRole('region', { name: 'Format: 9:16, speaker below' })).toBeTruthy();
    expect(radio('Speaker below').checked).toBe(true);
    expect(names('Room for the animation')).toEqual(['50%', '60%']);
    await user.click(radio(/Wide 16:9/));
    expect(latest).toEqual(LEFT_70);
    expect(radio('Speaker left').checked).toBe(true);
  });

  it('works by keyboard: arrows inside a group, Esc closes and the button has the focus', async () => {
    const { user, open } = await show();
    await open();
    await user.tab();
    expect(document.activeElement).toBe(radio(/Wide 16:9/));
    await user.tab();
    expect(document.activeElement).toBe(radio('No speaker'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(radio('Speaker left'));
    expect(latest).toEqual({ shape: '16:9', staging: { kind: 'beside', side: 'left' } });
    await user.tab();
    expect(document.activeElement).toBe(radio('60%'));
    await user.keyboard('{Escape}');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change format' }));
  });
});
