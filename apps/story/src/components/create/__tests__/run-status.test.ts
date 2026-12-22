// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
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
    ['update', 'Updating the storyboard…'],
    ['key-frames', 'Creating a storyboard…'],
    ['animated', 'Creating an animated draft…'],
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
