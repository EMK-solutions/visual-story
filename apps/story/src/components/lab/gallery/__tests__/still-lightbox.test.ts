// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_FRAME, type Project } from '@visual-flow/story-core';
import { StillLightbox, stepIndex, type Still } from '../StillLightbox';

vi.mock('../../../Stage', () => ({ Stage: ({ timeSeconds }: { timeSeconds: number }) => createElement('div', { 'data-testid': 'stage' }, `t=${timeSeconds}`) }));

const STILLS: Still[] = [
  { id: 'a', label: '1.1 First', time: 1 },
  { id: 'b', label: '1.2 Second', time: 4 },
  { id: 'c', label: '1.3 Third', time: 9 },
];
const project = { frame: DEMO_FRAME } as Project;

function Harness({ start, onClose }: { start: number; onClose: () => void }) {
  const [index, setIndex] = useState<number | null>(start);
  if (index === null) return createElement('p', null, 'closed');
  return createElement(StillLightbox, { project, stills: STILLS, index, onChange: (next: number | null) => (next === null ? (onClose(), setIndex(null)) : setIndex(next)) });
}

afterEach(cleanup);

describe('stepIndex', () => {
  it('stays inside the list', () => {
    expect(stepIndex(0, -1, 3)).toBe(0);
    expect(stepIndex(1, 1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(2);
  });
});

describe('StillLightbox', () => {
  it('shows the chosen still and goes on with the buttons and the arrow keys', () => {
    render(createElement(Harness, { start: 1, onClose: vi.fn() }));
    expect(screen.getByTestId('stage').textContent).toBe('t=4');
    expect(screen.getByText('(2 of 3)')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Next still'));
    expect(screen.getByTestId('stage').textContent).toBe('t=9');
    expect((screen.getByLabelText('Next still') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('stage').textContent).toBe('t=1');
  });

  it('closes on Escape and on a click outside the still, not on the still', () => {
    const onClose = vi.fn();
    render(createElement(Harness, { start: 0, onClose }));
    fireEvent.click(screen.getByTestId('stage'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByText('closed')).toBeTruthy();
  });

  it('closes on a click on the dark backdrop', () => {
    const onClose = vi.fn();
    render(createElement(Harness, { start: 0, onClose }));
    fireEvent.click(screen.getByTestId('still-lightbox'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
