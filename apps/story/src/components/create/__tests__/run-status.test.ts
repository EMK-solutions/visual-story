// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RunStatus, type RunStatusProps } from '../RunStatus';

const show = (state: RunStatusProps['state']) => render(createElement(RunStatus, { state }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('RunStatus', () => {
  it('says that the changes are saved, without a clock', () => {
    show({ kind: 'saving', mode: 'update' });
    expect(screen.getByRole('status').textContent).toBe('Saving your changes…');
    expect(screen.queryByText(/^\d+:\d\d$/)).toBeNull();
  });

  it.each([
    ['update', 'Writing the changes'],
    ['key-frames', 'Writing the storyboard'],
    ['animated', 'Writing the animated draft'],
  ] as const)('counts while it asks for %s, with the clock outside the live region', (mode, words) => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    show({ kind: 'asking', mode, startedAt: Date.now(), answers: [] });
    expect(screen.getByText('0:00')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(12_000));
    expect(screen.getByText('0:12')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(words);
  });

  it('takes the focus from the body', () => {
    show({ kind: 'saving', mode: 'update' });
    expect(document.activeElement).toBe(screen.getByRole('status').parentElement);
  });

  it('leaves the focus where it is', () => {
    const field = document.body.appendChild(document.createElement('input'));
    field.focus();
    show({ kind: 'saving', mode: 'update' });
    expect(document.activeElement).toBe(field);
  });
});

const answered = (...faults: number[]): RunStatusProps['state'] => {
  const now = Date.now();
  return { kind: 'asking', mode: 'update', startedAt: now, answers: faults.map((count, index) => ({ number: index + 1, most: 3, faults: count, endedAt: now })) };
};
const foldButton = () => screen.queryByRole('button', { name: 'Steps of the run' });
const steps = () => screen.queryByRole('list', { name: 'Finished steps' });

describe('RunStatus: the finished steps', () => {
  it('come with their fold button after the first answer, open, outside the live region; the focus stays', () => {
    const { rerender } = show(answered());
    const chip = document.activeElement;
    const live = screen.getByRole('status');
    expect(foldButton()).toBeNull();
    expect(steps()).toBeNull();
    rerender(createElement(RunStatus, { state: answered(3) }));
    expect(foldButton()?.getAttribute('aria-expanded')).toBe('true');
    expect(steps()?.textContent).toBe('✓Changes written0:00');
    const box = document.getElementById(foldButton()?.getAttribute('aria-controls') ?? '');
    expect(box?.textContent).toBe('✓Changes written0:00Total0:00');
    expect(screen.getByRole('status')).toBe(live);
    expect(live.textContent).toBe('Fixing 3 problems · pass 1 of 2');
    expect(live.contains(box)).toBe(false);
    expect(document.activeElement).toBe(chip);
    expect(chip).toBe(live.parentElement);
  });

  it('fold and open with Enter, and stay folded when the next answer comes', async () => {
    const user = userEvent.setup();
    const { rerender } = show(answered(3));
    await user.tab();
    expect(document.activeElement).toBe(foldButton());
    await user.keyboard('{Enter}');
    expect(steps()).toBeNull();
    expect(foldButton()?.getAttribute('aria-expanded')).toBe('false');
    rerender(createElement(RunStatus, { state: answered(3, 1) }));
    expect(steps()).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Fixing 1 problem · pass 2 of 2');
    await user.keyboard('{Enter}');
    expect(steps()?.children).toHaveLength(2);
  });
});
