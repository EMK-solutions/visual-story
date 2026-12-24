// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DRAFT, type SceneDraft } from '../scene-draft';
import { draftStorageKey, readDraft, writeDraft } from '../scene-draft-store';

const DRAFT: SceneDraft = { ticks: { r1: false }, starts: { 'r2:3-5': true }, titles: { 'r2:3-5': 'Pears' }, texts: { 'r2:6-8': 'Apples are yellow.' } };
const storage = window.localStorage;

afterEach(() => {
  vi.restoreAllMocks();
  storage.clear();
});

describe('the kept draft of scenes', () => {
  it('reads what was written, for each storyboard apart', () => {
    const other: SceneDraft = { ...EMPTY_DRAFT, ticks: { r9: true } };
    writeDraft(storage, 'plan', DRAFT);
    writeDraft(storage, 'review', other);
    expect([readDraft(storage, 'plan'), readDraft(storage, 'review'), readDraft(storage, 'none')]).toEqual([DRAFT, other, EMPTY_DRAFT]);
  });

  it('an empty draft removes the entry', () => {
    writeDraft(storage, 'plan', DRAFT);
    writeDraft(storage, 'plan', EMPTY_DRAFT);
    expect(storage.length).toBe(0);
  });

  it.each([
    ['broken JSON', '{"ticks":'],
    ['no object', '7'],
    ['another form', JSON.stringify({ ...DRAFT, starts: { a: 'yes' } })],
    ['a field too many', JSON.stringify({ ...DRAFT, scenes: [] })],
  ])('is empty for %s', (_case, kept) => {
    storage.setItem(draftStorageKey('plan'), kept);
    expect(readDraft(storage, 'plan')).toEqual(EMPTY_DRAFT);
  });

  it('goes on without a storage and with one that refuses', () => {
    expect(readDraft(null, 'plan')).toEqual(EMPTY_DRAFT);
    expect([writeDraft(null, 'plan', DRAFT), writeDraft(null, 'plan', EMPTY_DRAFT), writeDraft(storage, 'plan', DRAFT)]).toEqual([false, true, true]);
    const refuse = (): never => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    expect(writeDraft(storage, 'plan', DRAFT)).toBe(false);
    expect(readDraft(storage, 'plan')).toEqual(EMPTY_DRAFT);
  });

  it('removes the older draft when there is no room for the new one', () => {
    writeDraft(storage, 'plan', { ...EMPTY_DRAFT, ticks: { r1: true } });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    });
    expect(writeDraft(storage, 'plan', DRAFT)).toBe(false);
    expect(readDraft(storage, 'plan')).toEqual(EMPTY_DRAFT);
    expect(storage.length).toBe(0);
  });
});
