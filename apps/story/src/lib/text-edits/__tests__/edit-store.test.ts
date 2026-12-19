import { describe, expect, it } from 'vitest';
import type { AnswerTextField } from '@visual-flow/story-core';
import {
  BRACES_NOTICE,
  EMPTY_NOTICE,
  NO_STORAGE_NOTICE,
  NUMBER_NOTICE,
  READ_NOTICE,
  TOO_LONG_NOTICE,
  editsStorageKey,
  parsedEdit,
  readEdits,
  splitEdits,
  writeEdits,
  writeNotice,
} from '../edit-store';

/** A `Storage` over a map, with a switch that makes `setItem` throw as a full storage does. */
class FakeStorage implements Storage {
  readonly map = new Map<string, string>();
  isFull = false;
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.isFull) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    this.map.set(key, value);
  }
}

const KEY = 'frame-areas/fa-agenda';
const field = (key: string, value: string | number, label = key): AnswerTextField => ({ key, value, scope: 'element', elementIds: ['x'], label });
const item = () => editsStorageKey(KEY);

describe('editsStorageKey', () => {
  it('prefixes the story name', () => {
    expect(editsStorageKey(KEY)).toBe('visual-story:text-edits:v1:frame-areas/fa-agenda');
  });
});

describe('readEdits and writeEdits', () => {
  it('round-trips, and removes the item for no edits', () => {
    const storage = new FakeStorage();
    const edits = { a: { from: 'Plan', to: 'Plans' }, b: { from: 24, to: 30 } };
    expect(writeEdits(storage, KEY, edits)).toBeNull();
    expect(readEdits(storage, KEY)).toEqual({ edits, notice: null });
    expect(writeEdits(storage, KEY, {})).toBeNull();
    expect(storage.getItem(item())).toBeNull();
    expect(readEdits(storage, KEY)).toEqual({ edits: {}, notice: null });
  });

  it('ignores what cannot be read, and leaves the item', () => {
    const storage = new FakeStorage();
    const bad = ['{', JSON.stringify({ version: 2, edits: {} }), JSON.stringify({ version: 1, edits: { a: { from: 'x', to: 'y'.repeat(1001) } } }), JSON.stringify({ version: 1, edits: Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, { from: 'a', to: 'b' }])) })];
    for (const raw of bad) {
      storage.setItem(item(), raw);
      expect(readEdits(storage, KEY)).toEqual({ edits: {}, notice: READ_NOTICE });
      expect(storage.getItem(item())).toBe(raw);
    }
  });

  it('says so when there is no storage or it is full', () => {
    expect(readEdits(null, KEY)).toEqual({ edits: {}, notice: null });
    expect(writeEdits(null, KEY, { a: { from: 'x', to: 'y' } })).toBe(NO_STORAGE_NOTICE);
    const storage = new FakeStorage();
    storage.isFull = true;
    expect(writeEdits(storage, KEY, { a: { from: 'x', to: 'y' } })).toBe(writeNotice('The quota has been exceeded.'));
  });
});

describe('splitEdits', () => {
  const fields = [field('a', 'Plan', 'text'), field('b', 24, 'value')];

  it('keeps an edit live while its field holds `from`', () => {
    expect(splitEdits(fields, { a: { from: 'Plan', to: 'Plans' } })).toEqual({ live: { a: 'Plans' }, stale: [] });
  });

  it('makes an edit stale when the field changed or is gone', () => {
    const { live, stale } = splitEdits(fields, { zz: { from: 'x', to: 'y' }, b: { from: 24, to: 30 }, a: { from: 'Old', to: 'Plans' } });
    expect(live).toEqual({ b: 30 });
    expect(stale).toEqual([
      { key: 'a', edit: { from: 'Old', to: 'Plans' }, now: 'Plan', label: 'text' },
      { key: 'zz', edit: { from: 'x', to: 'y' }, now: null, label: 'zz' },
    ]);
  });
});

describe('parsedEdit', () => {
  const words = field('a', 'Plan');
  const count = field('b', 24);

  it('refuses empty words, braces and long words', () => {
    expect(parsedEdit(words, '  ')).toEqual({ ok: false, notice: EMPTY_NOTICE });
    expect(parsedEdit(words, 'a {{b}}')).toEqual({ ok: false, notice: BRACES_NOTICE });
    expect(parsedEdit(words, 'x'.repeat(1001))).toEqual({ ok: false, notice: TOO_LONG_NOTICE });
  });

  it('takes words as typed', () => {
    expect(parsedEdit(words, ' Plan ')).toEqual({ ok: true, to: ' Plan ' });
  });

  it('reads a number or refuses', () => {
    expect(parsedEdit(count, '12.5')).toEqual({ ok: true, to: 12.5 });
    for (const text of ['', 'abc', 'Infinity']) expect(parsedEdit(count, text)).toEqual({ ok: false, notice: NUMBER_NOTICE });
  });
});
