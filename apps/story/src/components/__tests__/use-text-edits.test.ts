// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRACES_NOTICE, EMPTY_NOTICE, TOO_MANY_NOTICE, editsStorageKey, writeNotice } from '@/lib/text-edits/edit-store';
import { useTextEdits } from '../use-text-edits';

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

type Json = Record<string, unknown>;
const KEY = 'frame-areas/fa-launch-review';
const NAME = 'elements/#audience/with/name';
const fetchStub = vi.fn();

let stored: Json;
let storage: FakeStorage;
let clock: number;

beforeAll(async () => {
  stored = JSON.parse(await readFile(path.join(process.cwd(), 'frame-areas', 'fa-launch-review.answer.json'), 'utf8')) as Json;
});
beforeEach(() => {
  storage = new FakeStorage();
  clock = 0;
  vi.stubGlobal('fetch', fetchStub);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchStub.mockClear();
});

const options = () => ({ storage, now: () => ++clock });
const save = (editKey: string, edits: Json) => storage.setItem(editsStorageKey(editKey), JSON.stringify({ version: 1, edits }));
const savedItem = () => storage.getItem(editsStorageKey(KEY));
const nameOf = (answer: unknown): unknown => ((answer as { elements: Json[] }).elements.find((element) => element.id === 'audience')?.with as Json).name;
const render = (editKey: string | null = KEY, answer: unknown = stored) => renderHook((props: { editKey: string | null; answer: unknown }) => useTextEdits(props.editKey, props.answer, options()), { initialProps: { editKey, answer } });

describe('useTextEdits', () => {
  it('is off without an edit key', () => {
    const { result } = render(null);
    expect(result.current.isEnabled).toBe(false);
    expect(result.current.fields).toEqual([]);
    expect(result.current.answer).toBe(stored);
    act(() => result.current.setText(NAME, 'x'));
    expect(result.current.count).toBe(0);
    expect(savedItem()).toBeNull();
  });

  it('reads saved edits after the first render and applies the live ones', () => {
    save(KEY, { [NAME]: { from: 'Audience', to: 'Audience and partners' } });
    const seen: unknown[] = [];
    const { result } = renderHook(() => {
      const state = useTextEdits(KEY, stored, options());
      seen.push(state.answer);
      return state;
    });
    expect(seen[0]).toBe(stored);
    expect(nameOf(result.current.answer)).toBe('Audience and partners');
    expect(result.current.revision).toBe(1);
    expect(result.current.appliedAt).toBeNull();
  });

  it('sets a text, saves it, and clears it when set back', () => {
    const { result } = render();
    act(() => result.current.setText(NAME, 'Audience and partners'));
    expect(result.current.live).toEqual({ [NAME]: 'Audience and partners' });
    expect(JSON.parse(savedItem() ?? '')).toEqual({ version: 1, edits: { [NAME]: { from: 'Audience', to: 'Audience and partners' } } });
    expect(result.current.count).toBe(1);
    expect(result.current.revision).toBe(1);
    expect(result.current.appliedAt).toBe(1);
    act(() => result.current.setText(NAME, 'Audience'));
    expect(result.current.count).toBe(0);
    expect(savedItem()).toBeNull();
    expect(result.current.answer).toBe(stored);
  });

  it('refuses texts it cannot use, without saving or redrawing', () => {
    const { result } = render();
    act(() => result.current.setText(NAME, '  '));
    expect(result.current.notice).toBe(EMPTY_NOTICE);
    act(() => result.current.setText(NAME, '{{x}}'));
    expect(result.current.notice).toBe(BRACES_NOTICE);
    expect(savedItem()).toBeNull();
    expect(result.current.revision).toBe(0);
    act(() => result.current.setText(NAME, 'Readers'));
    expect(result.current.notice).toBeNull();
  });

  it('keeps at most 200 edits per story', () => {
    const answer = { elements: Array.from({ length: 201 }, (_, index) => ({ id: `e${index}`, content: { kind: 'text', text: `Words ${index}` } })) };
    save(KEY, Object.fromEntries(Array.from({ length: 200 }, (_, index) => [`elements/#e${index}/content/text`, { from: `Words ${index}`, to: `New ${index}` }])));
    const { result } = render(KEY, answer);
    expect(result.current.count).toBe(200);
    act(() => result.current.setText('elements/#e200/content/text', 'Too many'));
    expect(result.current.notice).toBe(TOO_MANY_NOTICE);
    expect(result.current.count).toBe(200);
    act(() => result.current.setText('elements/#e0/content/text', 'Changed again'));
    expect(result.current.notice).toBeNull();
    expect(result.current.live['elements/#e0/content/text']).toBe('Changed again');
  });

  it('keeps an edit for the page when the storage is full', () => {
    storage.isFull = true;
    const { result } = render();
    act(() => result.current.setText(NAME, 'Readers'));
    expect(result.current.notice).toBe(writeNotice('The quota has been exceeded.'));
    expect(result.current.live[NAME]).toBe('Readers');
  });

  it('lists an edit as stale when the stored words changed, and discards it', () => {
    save(KEY, { [NAME]: { from: 'Audience', to: 'Audience and partners' } });
    const { result, rerender } = render();
    const changed = { ...stored, elements: (stored.elements as Json[]).map((element) => (element.id === 'audience' ? { ...element, with: { ...(element.with as Json), name: 'Readers' } } : element)) };
    rerender({ editKey: KEY, answer: changed });
    expect(result.current.stale).toMatchObject([{ key: NAME, now: 'Readers' }]);
    expect(result.current.answer).toBe(changed);
    act(() => result.current.discardStale());
    expect(result.current.stale).toEqual([]);
    expect(savedItem()).toBeNull();
  });

  it('sets a field back and discards all edits', () => {
    const { result } = render();
    act(() => result.current.setText(NAME, 'Readers'));
    act(() => result.current.reset(NAME));
    expect(result.current.count).toBe(0);
    expect(savedItem()).toBeNull();
    act(() => result.current.setText(NAME, 'Readers'));
    act(() => result.current.discardAll());
    expect(result.current.count).toBe(0);
    expect(savedItem()).toBeNull();
  });

  it('reads the edits of another story when the key changes', () => {
    save('frame-areas/other', { [NAME]: { from: 'Audience', to: 'Other words' } });
    const { result, rerender } = render();
    expect(result.current.count).toBe(0);
    rerender({ editKey: 'frame-areas/other', answer: stored });
    expect(nameOf(result.current.answer)).toBe('Other words');
  });

  it('never calls the network', () => {
    const { result } = render();
    act(() => result.current.setText(NAME, 'Readers'));
    expect(fetchStub).not.toHaveBeenCalled();
  });
});
