// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PanelGroup } from '../PanelGroup';

afterEach(cleanup);

type Current = { id: string; label: string } | null;

const group = (current: Current = null, isOnly = false) =>
  createElement(PanelGroup, { title: 'Camera', isOnly, current, children: createElement('p', null, 'rows') });

const heading = (container: HTMLElement): HTMLButtonElement => container.querySelector('h3 button') as HTMLButtonElement;
const isOpen = (container: HTMLElement): boolean => heading(container).getAttribute('aria-expanded') === 'true';
const isHidden = (container: HTMLElement): boolean => container.querySelector('p')?.closest('[hidden]') !== null;

describe('PanelGroup', () => {
  it('starts closed, with its rows hidden', () => {
    const { container } = render(group());
    expect(isOpen(container)).toBe(false);
    expect(isHidden(container)).toBe(true);
  });

  it('starts open when it is the only group of its section', () => {
    const { container } = render(group(null, true));
    expect(isOpen(container)).toBe(true);
    expect(isHidden(container)).toBe(false);
  });

  it('opens and closes on a click of its heading', () => {
    const { container } = render(group());
    fireEvent.click(heading(container));
    expect(isOpen(container)).toBe(true);
    expect(isHidden(container)).toBe(false);
    fireEvent.click(heading(container));
    expect(isOpen(container)).toBe(false);
    expect(isHidden(container)).toBe(true);
  });

  it('starts open when it holds the current item, and names it once closed', () => {
    const { container } = render(group({ id: 'a', label: 'Pan strip' }));
    expect(isOpen(container)).toBe(true);
    expect(heading(container).textContent).not.toContain('Pan strip');
    fireEvent.click(heading(container));
    expect(isOpen(container)).toBe(false);
    expect(heading(container).textContent).toContain('Pan strip');
  });

  it('opens when the current item arrives in it', () => {
    const { container, rerender } = render(group());
    rerender(group({ id: 'a', label: 'Pan strip' }));
    expect(isOpen(container)).toBe(true);
  });

  it('opens again for another current item, but not for the same one', () => {
    const { container, rerender } = render(group({ id: 'a', label: 'Pan strip' }));
    fireEvent.click(heading(container));
    rerender(group({ id: 'a', label: 'Pan strip' }));
    expect(isOpen(container)).toBe(false);
    rerender(group({ id: 'b', label: 'Zoom view' }));
    expect(isOpen(container)).toBe(true);
  });

  it('stays open when the current item leaves it', () => {
    const { container, rerender } = render(group({ id: 'a', label: 'Pan strip' }));
    rerender(group());
    expect(isOpen(container)).toBe(true);
  });
});
