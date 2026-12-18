// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UseCaseRow } from '../UseCaseRow';

afterEach(cleanup);
const current = { id: 'beyond-slides' as const, version: 'v1' as const };

describe('UseCaseRow', () => {
  it('shows v1 for a kept use case, v2 when there is one, and the star of the best version', () => {
    render(createElement(UseCaseRow, { id: 'kl5-02-timeline-history', versions: ['v1', 'v2'] as const, hasV2: true, best: 'v1', current, onSelect: vi.fn() }));
    expect(screen.getByRole('button', { name: 'Food bank history v1' }).textContent).toBe('v1 ★');
    expect(screen.getByRole('button', { name: 'Food bank history v2' }).textContent).toBe('v2');
  });

  it('puts the star on v2 when v2 is the best, and nowhere without a best', () => {
    const { rerender } = render(createElement(UseCaseRow, { id: 'kl5-02-timeline-history', versions: ['v1', 'v2'] as const, hasV2: true, best: 'v2', current, onSelect: vi.fn() }));
    expect(screen.getByRole('button', { name: 'Food bank history v2' }).textContent).toBe('v2 ★');
    expect(screen.getByRole('button', { name: 'Food bank history v1' }).textContent).toBe('v1');
    rerender(createElement(UseCaseRow, { id: 'kl5-02-timeline-history', versions: ['v1', 'v2'] as const, hasV2: true, current, onSelect: vi.fn() }));
    expect(screen.queryByText(/★/)).toBeNull();
  });

  it('hides a rebuilt use case until its v2 is there', () => {
    const { container } = render(createElement(UseCaseRow, { id: 'kl3-06-move-on-keep-goal', versions: ['v2'] as const, hasV2: false, current, onSelect: vi.fn() }));
    expect(container.textContent).toBe('');
  });

  it('opens the newest version from the name, and a chosen one from its switch', () => {
    const onSelect = vi.fn();
    render(createElement(UseCaseRow, { id: 'c05-quarterly-kpis', versions: ['v1', 'v2'] as const, hasV2: true, current, onSelect }));
    fireEvent.click(screen.getByText('Quarterly results'));
    fireEvent.click(screen.getByRole('button', { name: 'Quarterly results v1' }));
    expect(onSelect.mock.calls).toEqual([
      ['c05-quarterly-kpis', 'v2'],
      ['c05-quarterly-kpis', 'v1'],
    ]);
  });

  it('shows only the versions of its row', () => {
    render(createElement(UseCaseRow, { id: 'kl5-02-timeline-history', versions: ['v1'] as const, hasV2: true, current, onSelect: vi.fn() }));
    expect(screen.getByRole('button', { name: 'Food bank history v1' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Food bank history v2' })).toBeNull();
  });

  it('is not the current row when the current version is in another row', () => {
    const onSelect = vi.fn();
    const inOtherRow = { id: 'c01-media-library' as const, version: 'v2' as const };
    render(createElement(UseCaseRow, { id: 'c01-media-library', versions: ['v1'] as const, hasV2: true, current: inOtherRow, onSelect }));
    const name = screen.getByText('AI Media Library');
    expect(name.getAttribute('aria-current')).toBeNull();
    fireEvent.click(name);
    expect(onSelect).toHaveBeenCalledWith('c01-media-library', 'v1');
  });

  it('shows a v1-only row before the v2 exists', () => {
    render(createElement(UseCaseRow, { id: 'c01-media-library', versions: ['v1'] as const, hasV2: false, current, onSelect: vi.fn() }));
    expect(screen.getByRole('button', { name: 'AI Media Library v1' })).toBeTruthy();
  });
});
