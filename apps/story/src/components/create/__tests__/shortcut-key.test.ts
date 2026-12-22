import { describe, expect, it } from 'vitest';
import { shortcutKey } from '../shortcut-key';

describe('shortcutKey', () => {
  it.each([
    ['the Latin letter, whatever its case', 'N', 'KeyN', 'n'],
    ['the printed letter of another Latin layout', 'x', 'KeyB', 'x'],
    ['the printed letter at another place', 'b', 'KeyN', 'b'],
    ['the place on another alphabet', '\u0442', 'KeyN', 'n'],
    ['the place on another alphabet, with Shift', '\u0418', 'KeyB', 'b'],
    ['a named key', 'Escape', 'KeyN', 'Escape'],
    ['a sign that is at no letter', ' ', 'Space', ' '],
  ])('takes %s', (_name, key, code, expected) => {
    expect(shortcutKey({ key, code })).toBe(expected);
  });
});
