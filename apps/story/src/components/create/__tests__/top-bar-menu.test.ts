// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { TopBarMenu } from '../TopBarMenu';

afterEach(cleanup);

function show() {
  render(
    createElement(
      'div',
      null,
      createElement('p', null, 'Outside'),
      createElement(TopBarMenu, {
        label: 'Version 1 of 1',
        children: (close: () => void) => createElement('button', { type: 'button', onClick: close }, 'Done'),
      }),
    ),
  );
  return userEvent.setup();
}
const button = () => screen.getByRole('button', { name: 'Version 1 of 1' });
const content = () => screen.queryByRole('button', { name: 'Done' });

describe('TopBarMenu', () => {
  it('opens and closes by its button', async () => {
    const user = show();
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(content()).toBeNull();
    await user.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(button().getAttribute('aria-controls') ?? '')?.contains(content())).toBe(true);
    await user.click(button());
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(content()).toBeNull();
  });

  it('closes on Esc inside, puts the focus back on the button and marks the event as handled', async () => {
    const user = show();
    await user.click(button());
    const inside = content() as HTMLElement;
    inside.focus();
    const isNotPrevented = fireEvent.keyDown(inside, { key: 'Escape' });
    expect(isNotPrevented).toBe(false);
    expect(content()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('leaves Esc alone while closed', () => {
    show();
    expect(fireEvent.keyDown(button(), { key: 'Escape' })).toBe(true);
  });

  it('closes on a click outside and stays on a click inside', async () => {
    const user = show();
    await user.click(button());
    fireEvent.pointerDown(content() as HTMLElement);
    expect(content()).not.toBeNull();
    await user.click(screen.getByText('Outside'));
    expect(content()).toBeNull();
    expect(document.activeElement).not.toBe(button());
  });

  it('closes when the content asks, with the focus on the button', async () => {
    const user = show();
    await user.click(button());
    await user.click(content() as HTMLElement);
    expect(content()).toBeNull();
    expect(document.activeElement).toBe(button());
  });
});
