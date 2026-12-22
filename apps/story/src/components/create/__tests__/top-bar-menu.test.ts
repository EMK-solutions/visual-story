// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  it('closes on Esc with the focus outside', async () => {
    const user = show();
    await user.click(button());
    button().blur();
    expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false);
    expect(content()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('closes when Tab leaves it, and leaves the focus where it went', async () => {
    const user = show();
    const outside = document.body.appendChild(document.createElement('button'));
    await user.click(button());
    await user.tab();
    expect(document.activeElement).toBe(content());
    await user.tab();
    expect(document.activeElement).toBe(outside);
    expect(content()).toBeNull();
    outside.remove();
  });

  it.each(['removed', 'disabled'])('takes the focus when the control that had it is %s', async (change) => {
    function Restore() {
      const [isPressed, setPressed] = useState(false);
      if (isPressed && change === 'removed') return createElement('p', null, 'Restored');
      return createElement('button', { type: 'button', disabled: isPressed, onClick: () => setPressed(true) }, 'Restore');
    }
    render(createElement(TopBarMenu, { label: 'Menu', children: () => createElement(Restore) }));
    const user = userEvent.setup();
    const menu = screen.getByRole('button', { name: 'Menu' });
    await user.click(menu);
    await user.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(document.activeElement?.id).toBe(menu.getAttribute('aria-controls')));
    expect(menu.getAttribute('aria-expanded')).toBe('true');
  });

  it('stays open on an Esc that something else handled', async () => {
    const user = show();
    await user.click(button());
    const field = document.body.appendChild(document.createElement('textarea'));
    field.addEventListener('keydown', (event) => event.preventDefault());
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(content()).not.toBeNull();
    field.remove();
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

  it('has the focus after a click on its text, so that Esc closes it', async () => {
    const user = show();
    await user.click(button());
    const text = document.getElementById(button().getAttribute('aria-controls') ?? '') as HTMLElement;
    await user.click(text);
    expect(document.activeElement).toBe(text);
    await user.keyboard('{Escape}');
    expect(content()).toBeNull();
  });

  it('keeps the keys of the page inside while open, without preventing what they do', async () => {
    const user = show();
    const onKey = vi.fn();
    window.addEventListener('keydown', onKey);
    fireEvent.keyDown(button(), { key: 'PageDown' });
    expect(onKey).toHaveBeenCalledTimes(1);
    await user.click(button());
    for (const key of ['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', ' ']) expect(fireEvent.keyDown(content() as HTMLElement, { key })).toBe(true);
    expect(onKey).toHaveBeenCalledTimes(1);
    window.removeEventListener('keydown', onKey);
  });

  it('is called by its name, with the label as a sign only', async () => {
    render(createElement(TopBarMenu, { label: '⋯', name: 'Move this scene', isNarrow: true, children: () => createElement('p', null, 'Inside') }));
    const sign = screen.getByRole('button', { name: 'Move this scene' });
    expect(sign.textContent).toBe('⋯');
    await userEvent.setup().click(sign);
    expect(screen.getByText('Inside')).toBeTruthy();
  });

  it('shows ▾ beside a label without a name', () => {
    show();
    expect(button().textContent).toBe('Version 1 of 1▾');
    expect(button().hasAttribute('aria-label')).toBe(false);
  });

  it('closes when the content asks, with the focus on the button', async () => {
    const user = show();
    await user.click(button());
    await user.click(content() as HTMLElement);
    expect(content()).toBeNull();
    expect(document.activeElement).toBe(button());
  });
});
