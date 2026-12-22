// @vitest-environment jsdom
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPACE_PLAYS, useReviewKeys } from '../use-review-keys';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function start({ isOn = true, isEscaped = true } = {}) {
  const keys = { onStep: vi.fn(), onToggle: vi.fn(), onEscape: vi.fn(() => isEscaped) };
  renderHook(() => useReviewKeys(keys, isOn));
  return keys;
}
/** False when the hook took the key for itself. */
const press = (key: string, target: Element = document.body, more: KeyboardEventInit = {}) => fireEvent.keyDown(target, { key, ...more });
const add = (tag: string): Element => document.body.appendChild(document.createElement(tag));

describe('useReviewKeys', () => {
  it.each([
    ['ArrowRight', 1],
    ['PageDown', 1],
    ['ArrowLeft', -1],
    ['PageUp', -1],
  ])('steps on %s', (key, by) => {
    const keys = start();
    expect(press(key)).toBe(false);
    expect(keys.onStep).toHaveBeenCalledWith(by);
  });

  it('plays or pauses on Space, and closes on Esc', () => {
    const keys = start();
    expect(press(' ')).toBe(false);
    expect(press('Escape')).toBe(false);
    expect(keys.onToggle).toHaveBeenCalledTimes(1);
    expect(keys.onEscape).toHaveBeenCalledTimes(1);
  });

  it('leaves Esc alone when it does nothing', () => {
    start({ isEscaped: false });
    expect(press('Escape')).toBe(true);
  });

  it('keeps out of a text field, of Alt with an arrow and of a handled event', () => {
    const keys = start();
    for (const tag of ['input', 'textarea', 'select']) press('ArrowRight', add(tag));
    press('ArrowLeft', document.body, { altKey: true });
    press('ArrowLeft', document.body, { ctrlKey: true });
    press('ArrowLeft', document.body, { metaKey: true });
    const own = add('div');
    own.addEventListener('keydown', (event) => event.preventDefault());
    press('ArrowRight', own);
    expect(keys.onStep).not.toHaveBeenCalled();
  });

  it('leaves Shift with an arrow to the selection of text', () => {
    const keys = start();
    expect(press('ArrowRight', document.body, { shiftKey: true })).toBe(true);
    expect(keys.onStep).not.toHaveBeenCalled();
  });

  it('plays once while Space is held down', () => {
    const keys = start();
    press(' ');
    expect(press(' ', document.body, { repeat: true })).toBe(false);
    expect(keys.onToggle).toHaveBeenCalledTimes(1);
  });

  it('takes Esc in a text field too', () => {
    const keys = start();
    press('Escape', add('textarea'));
    expect(keys.onEscape).toHaveBeenCalledTimes(1);
  });

  it('plays on Space on a button that picks a frame', () => {
    const keys = start();
    const tile = add('button');
    for (const [name, value] of Object.entries(SPACE_PLAYS)) tile.setAttribute(name, value);
    expect(press(' ', tile)).toBe(false);
    expect(keys.onToggle).toHaveBeenCalledTimes(1);
  });

  it('lets Space press a button', () => {
    const keys = start();
    expect(press(' ', add('button'))).toBe(true);
    expect(keys.onToggle).not.toHaveBeenCalled();
  });

  it('does nothing while it is off', () => {
    const keys = start({ isOn: false });
    expect(press('ArrowRight')).toBe(true);
    expect(keys.onStep).not.toHaveBeenCalled();
  });
});
