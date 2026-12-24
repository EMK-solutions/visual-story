// @vitest-environment jsdom
import { act, cleanup, configure, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useTextFocus } from '../use-text-focus';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

function add<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return document.body.appendChild(element);
}
const send = (name: string): void => act(() => void document.body.dispatchEvent(new Event(name, { bubbles: true })));
const rest = (): Promise<void> => act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

describe('useTextFocus', () => {
  it.each([
    ['textarea', {}, true],
    ['input', { type: 'text' }, true],
    ['input', {}, true],
    ['div', { contenteditable: 'true', tabindex: '0' }, true],
    ['input', { type: 'checkbox' }, false],
    ['input', { type: 'range' }, false],
    ['button', {}, false],
  ] as const)('%s %j: %s', (tag, attributes, isText) => {
    const { result } = renderHook(() => useTextFocus());
    act(() => add(tag, attributes).focus());
    expect(result.current).toBe(isText);
  });

  it('sees a field that has the focus already, and stays true on the way to another one', async () => {
    const [first, second] = [add('textarea'), add('input')];
    first.focus();
    const seen: boolean[] = [];
    renderHook(() => seen.push(useTextFocus()));
    act(() => second.focus());
    await rest();
    expect(seen.lastIndexOf(false)).toBe(0);
    expect(seen.at(-1)).toBe(true);
  });

  it('goes on at the buttons of a note editor, until the focus leaves it', async () => {
    const editor = add('div', { 'data-note-editor': '' });
    const [field, reach, outside] = [editor.appendChild(document.createElement('textarea')), editor.appendChild(document.createElement('button')), add('button')];
    const { result } = renderHook(() => useTextFocus());
    for (const inside of [field, reach]) {
      act(() => inside.focus());
      await rest();
      expect(result.current).toBe(true);
    }
    act(() => outside.focus());
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('ends after the click that took the focus away', async () => {
    const field = add('textarea');
    const { result } = renderHook(() => useTextFocus());
    act(() => field.focus());
    send('pointerdown');
    act(() => field.blur());
    await rest();
    expect(result.current).toBe(true);
    send('pointerup');
    await waitFor(() => expect(result.current).toBe(false));
  });

  it('ends when the field was taken off the page', async () => {
    const field = add('textarea');
    const { result } = renderHook(() => useTextFocus());
    act(() => field.focus());
    field.remove();
    send('keyup');
    await waitFor(() => expect(result.current).toBe(false));
  });
});
