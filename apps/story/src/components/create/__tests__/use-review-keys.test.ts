// @vitest-environment jsdom
import { cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SPACE_PLAYS, useReviewKeys } from '../use-review-keys';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

function start({ isOn = true, isEscaped = true } = {}) {
  const keys = { onStep: vi.fn(), onToggle: vi.fn(), onEscape: vi.fn(() => isEscaped), onNote: vi.fn(() => true), onBefore: vi.fn(() => true) };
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

  it('steps from a checkbox and the slider; Space presses the checkbox and plays on the slider', () => {
    const keys = start();
    const [checkbox, range] = ['checkbox', 'range'].map((type) => Object.assign(add('input'), { type }));
    for (const input of [checkbox!, range!]) expect(press('ArrowRight', input)).toBe(false);
    expect(keys.onStep).toHaveBeenCalledTimes(2);
    expect(press(' ', checkbox)).toBe(true);
    expect(press(' ', range)).toBe(false);
    expect(keys.onToggle).toHaveBeenCalledTimes(1);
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

  it('leaves Esc and N to a field', () => {
    const keys = start();
    for (const tag of ['input', 'textarea', 'select']) for (const key of ['Escape', 'n']) expect(press(key, add(tag))).toBe(true);
    expect(keys.onEscape).not.toHaveBeenCalled();
    expect(keys.onNote).not.toHaveBeenCalled();
  });

  it('goes out once while Esc is held down', () => {
    const keys = start();
    press('Escape');
    press('Escape', document.body, { repeat: true });
    expect(keys.onEscape).toHaveBeenCalledTimes(1);
  });

  it('takes N on the page and on a button, not with Ctrl', () => {
    const keys = start();
    expect(press('n')).toBe(false);
    expect(press('N', add('button'), { shiftKey: true })).toBe(false);
    expect(press('n', document.body, { ctrlKey: true })).toBe(true);
    expect(keys.onNote).toHaveBeenCalledTimes(2);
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

describe('B', () => {
  it('asks for the frame before with the code of the key, also with Shift', () => {
    const keys = start();
    expect(press('b', document.body, { code: 'KeyB' })).toBe(false);
    expect(press('B', document.body, { code: 'KeyB', shiftKey: true })).toBe(false);
    expect(keys.onBefore.mock.calls).toEqual([['KeyB'], ['KeyB']]);
  });

  it('is at its place on a keyboard with another alphabet, and at its letter on a Latin one', () => {
    const keys = start();
    expect(press('\u0438', document.body, { code: 'KeyB' })).toBe(false);
    expect(press('\u0422', document.body, { code: 'KeyN', shiftKey: true })).toBe(false);
    expect([keys.onBefore.mock.calls.length, keys.onNote.mock.calls.length]).toEqual([1, 1]);
    // Dvorak prints x at the place of B.
    expect(press('x', document.body, { code: 'KeyB' })).toBe(true);
    expect(keys.onBefore).toHaveBeenCalledTimes(1);
  });

  it('starts nothing anew for a held key, and leaves a field alone', () => {
    const keys = start();
    expect(press('b', document.body, { repeat: true })).toBe(false);
    expect(press('b', add('textarea'))).toBe(true);
    expect(press('b', document.body, { ctrlKey: true })).toBe(true);
    expect(keys.onBefore).not.toHaveBeenCalled();
  });
});
