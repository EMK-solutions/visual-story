// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CommandBox } from '../CommandBox';

const write = vi.fn<(text: string) => Promise<void>>();
const button = (): HTMLElement => screen.getByRole('button', { name: 'Copy command for Codex' });
const says = (): string | null => screen.getByRole('status').textContent;
/** `fireEvent`: the real clock of `userEvent` would wait for the fake one. */
const press = (): Promise<void> => act(async () => void fireEvent.click(button()));
const wait = (ms: number): Promise<void> => act(async () => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  write.mockReset().mockResolvedValue();
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: write } });
  render(createElement(CommandBox, { label: 'command for Codex', text: 'codex mcp login animastory' }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('copies the text and says so for 2 seconds', async () => {
  expect(says()).toBe('');
  await press();
  expect(write).toHaveBeenCalledExactlyOnceWith('codex mcp login animastory');
  expect([button().textContent, says()]).toEqual(['Copied', 'Copied']);
  await wait(1999);
  expect(says()).toBe('Copied');
  await wait(1);
  expect([button().textContent, says()]).toEqual(['Copy', '']);
});

it('counts the 2 seconds from the last copy', async () => {
  await press();
  await wait(1500);
  await press();
  await wait(1500);
  expect(says()).toBe('Copied');
});

it('says what to do when the browser does not copy', async () => {
  write.mockRejectedValue(new Error('not allowed'));
  await press();
  expect([button().textContent, says()]).toEqual(['Copy', 'Not copied. Select the text and copy it yourself.']);
});
