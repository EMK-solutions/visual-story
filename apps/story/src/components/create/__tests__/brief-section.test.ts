// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BriefSection, type BriefSectionProps } from '../BriefSection';

const onToggle = vi.fn();
function Harness(over: Partial<BriefSectionProps>) {
  const [isOpen, setIsOpen] = useState(false);
  const toggle = () => {
    onToggle();
    setIsOpen((open) => !open);
  };
  return createElement(BriefSection, { title: 'Colours', value: 'Midnight', level: 3, summary: 'The summary', isOpen, onToggle: toggle, children: createElement('input', { 'aria-label': 'An option' }), ...over });
}
const show = (over: Partial<BriefSectionProps> = {}) => render(createElement(Harness, over));

afterEach(() => {
  cleanup();
  onToggle.mockClear();
});

describe('a section of the Brief', () => {
  it('shows the choice and the summary while closed, and no options', () => {
    show({ hint: 'optional' });
    expect(screen.getByRole('region', { name: 'Colours: Midnight' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Colours: Midnight');
    expect(document.body.textContent).toContain('The summary');
    expect(document.body.textContent).toContain('optional');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('opens and closes by one button that stays the same element and keeps the focus', async () => {
    const user = userEvent.setup();
    show();
    const button = screen.getByRole('button', { name: 'Change colours' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    await user.click(button);
    expect(screen.getByRole('button', { name: 'Done with colours' })).toBe(button);
    expect(button.textContent).toBe('Done');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(button);
    expect(screen.getByRole('textbox', { name: 'An option' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('The summary');
    await user.click(button);
    expect(screen.getByRole('button', { name: 'Change colours' })).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('closes on Esc from inside and puts the focus on the button', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: 'Change colours' }));
    await user.click(screen.getByRole('textbox'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change colours' }));
  });

  it('leaves an Esc alone that was handled already, or that comes while closed', async () => {
    const user = userEvent.setup();
    show();
    const button = screen.getByRole('button', { name: 'Change colours' });
    fireEvent.keyDown(button, { key: 'Escape' });
    expect(onToggle).not.toHaveBeenCalled();
    await user.click(button);
    const handled = createEvent.keyDown(button, { key: 'Escape' });
    handled.preventDefault();
    fireEvent(button, handled);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('textbox')).toBeTruthy();
  });

  it('names the closed button by changeLabel', async () => {
    const user = userEvent.setup();
    show({ title: 'Goal', value: undefined, changeLabel: 'Add a goal' });
    expect(screen.getByRole('region', { name: 'Goal' })).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Add a goal' });
    expect(button.textContent).toBe('Add a goal');
    await user.click(button);
    expect(screen.getByRole('button', { name: 'Done with goal' })).toBe(button);
  });

  it('brings itself into sight when it opens, and its heading last', async () => {
    const user = userEvent.setup();
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this.tagName);
    };
    try {
      show();
      expect(scrolled).toEqual([]);
      await user.click(screen.getByRole('button', { name: 'Change colours' }));
      expect(scrolled).toEqual(['SECTION', 'DIV']);
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });
});
