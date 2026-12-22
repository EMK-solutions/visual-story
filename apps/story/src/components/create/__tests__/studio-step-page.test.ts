// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StudioStepPage } from '../StudioStepPage';
import type { StudioStep } from '../studio-steps';

const onStep = vi.fn();
function Harness({ initial }: { initial: StudioStep }) {
  const [step, setStep] = useState(initial);
  const go = (next: StudioStep) => {
    onStep(next);
    setStep(next);
  };
  const other = createElement('button', { type: 'button', onClick: () => go(3) }, 'Straight to 3');
  return createElement(StudioStepPage, { step, head: other, onStep: go, children: `Step ${step}` });
}
const show = (initial: StudioStep) => render(createElement(Harness, { initial }));

afterEach(() => {
  cleanup();
  onStep.mockClear();
});

describe('the page of steps 1 to 3', () => {
  it('goes on from steps 1 and 2 by the top row; step 3 has no such button', async () => {
    const user = userEvent.setup();
    show(1);
    await user.click(screen.getByRole('button', { name: 'Next: Script' }));
    expect(onStep).toHaveBeenLastCalledWith(2);
    await user.click(screen.getByRole('button', { name: 'Next: Create' }));
    expect(onStep).toHaveBeenLastCalledWith(3);
    expect(screen.queryByRole('button', { name: /^Next/ })).toBeNull();
  });

  it('puts the focus on the new step after Next, and only then', async () => {
    const user = userEvent.setup();
    show(1);
    expect(document.activeElement).toBe(document.body);
    await user.click(screen.getByRole('button', { name: 'Next: Script' }));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Script' }));
    const straight = screen.getByRole('button', { name: 'Straight to 3' });
    await user.click(straight);
    expect(screen.getByRole('region', { name: 'Create' })).toBeTruthy();
    expect(document.activeElement).toBe(straight);
  });

  it('moves on one step only on a double click on Next', async () => {
    const user = userEvent.setup();
    show(1);
    await user.dblClick(screen.getByRole('button', { name: 'Next: Script' }));
    expect(onStep.mock.calls).toEqual([[2]]);
  });

  it('moves on one step only when Enter is pressed twice on Next', async () => {
    const user = userEvent.setup();
    show(1);
    screen.getByRole('button', { name: 'Next: Script' }).focus();
    await user.keyboard('{Enter}{Enter}');
    expect(onStep.mock.calls).toEqual([[2]]);
  });
});
