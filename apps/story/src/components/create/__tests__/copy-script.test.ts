// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { scenesToScript } from '@/lib/storyboard-scenes';
import { CopyScript } from '../CopyScript';

const scenes: StoryboardScene[] = [
  { id: 'scene-a', title: 'One', shows: 'A chart.', speech: 'First words.' },
  { id: 'scene-b', title: 'Two', shows: '', speech: 'More words.' },
];
const setClipboard = (value: unknown) => Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
const copy = async (clipboard: unknown) => {
  const user = userEvent.setup();
  setClipboard(clipboard);
  render(createElement(CopyScript, { scenes }));
  await user.click(screen.getByRole('button', { name: 'Copy as text' }));
};

afterEach(() => {
  cleanup();
  setClipboard(undefined);
});

describe('Copy as text', () => {
  it('writes the script and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    await copy({ writeText });
    expect(writeText).toHaveBeenCalledWith(scenesToScript(scenes));
    expect(screen.getByText('Copied as text.')).toBeTruthy();
  });

  it('shows the text in a read-only box without a clipboard', async () => {
    await copy(undefined);
    const box = screen.getByLabelText<HTMLTextAreaElement>('Script as text');
    expect(box.readOnly).toBe(true);
    expect(box.value).toBe(scenesToScript(scenes));
    expect(screen.getByText('Copy it from here.')).toBeTruthy();
  });

  it('shows the box when writing is refused', async () => {
    await copy({ writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    expect(screen.getByLabelText('Script as text')).toBeTruthy();
  });

  it('is disabled with no scenes', () => {
    render(createElement(CopyScript, { scenes: [] }));
    expect((screen.getByRole('button', { name: 'Copy as text' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
