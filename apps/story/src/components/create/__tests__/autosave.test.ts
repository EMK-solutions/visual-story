import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, MAX_APPROVALS, MAX_NOTES, type StoryboardEdit } from '@/lib/storyboard-doc';
import { createAutosave, editOf, AUTOSAVE_DELAY_MS, type SaveState } from '../autosave';
import type { SaveResult } from '../studio-api';
import { storedDoc } from './fake-api';

const AT = '2026-12-01T12:00:00.000Z';
const edit = (name: string, extra: Record<string, unknown> = {}): StoryboardEdit =>
  ({ name, settings: DEFAULT_STORYBOARD_SETTINGS, scenes: [], notes: [], approvals: [], ...extra }) as StoryboardEdit;

function setup(results: SaveResult[] = []) {
  const states: SaveState[] = [];
  const queue = [...results];
  const save = vi.fn(async (_edit: StoryboardEdit, _options: { keepalive: boolean }): Promise<SaveResult> => queue.shift() ?? { kind: 'ok', doc: storedDoc() });
  const onSaved = vi.fn();
  const autosave = createAutosave({ save, onState: (state) => states.push(state), onSaved });
  return { autosave, save, onSaved, states };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('editOf', () => {
  it('picks exactly the five fields PUT may change', () => {
    const doc = storedDoc({ approvals: [{ versionId: 'v1', frameId: 'p1', at: '2026-12-01T12:00:00.000Z' }] });
    const picked = editOf(doc);
    expect(Object.keys(picked).sort()).toEqual(['approvals', 'name', 'notes', 'scenes', 'settings']);
    expect(picked.approvals).toBe(doc.approvals);
  });
});

describe('autosave', () => {
  it('saves one push after the delay: waiting, saving, saved', async () => {
    const { autosave, save, onSaved, states } = setup();
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS - 1);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(states.map((state) => state.kind)).toEqual(['waiting', 'saving', 'saved']);
    expect(onSaved).toHaveBeenCalledWith(storedDoc());
  });

  it('sends only the last of three pushes within the delay', async () => {
    const { autosave, save } = setup();
    autosave.push(edit('A'));
    autosave.push(edit('B'));
    autosave.push(edit('C'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0].name).toBe('C');
  });

  it('sends a push made while saving right after, once', async () => {
    let release: (result: SaveResult) => void = () => undefined;
    const states: SaveState[] = [];
    const save = vi
      .fn<(edit: StoryboardEdit, options: { keepalive: boolean }) => Promise<SaveResult>>()
      .mockImplementationOnce(() => new Promise((resolve) => (release = resolve)))
      .mockResolvedValue({ kind: 'ok', doc: storedDoc() });
    const autosave = createAutosave({ save, onState: (state) => states.push(state), onSaved: () => undefined });
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    autosave.push(edit('B'));
    autosave.push(edit('C'));
    expect(save).toHaveBeenCalledTimes(1);
    release({ kind: 'ok', doc: storedDoc() });
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0].name).toBe('C');
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 3);
    expect(save).toHaveBeenCalledTimes(2);
    expect(states.at(-1)).toEqual({ kind: 'saved' });
  });

  it('sends exactly the five fields of an edit', async () => {
    const { autosave, save } = setup();
    autosave.push(edit('A', { currentVersionId: 'v1', versions: [], id: 'x' }));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(Object.keys(save.mock.calls[0]?.[0] ?? {}).sort()).toEqual(['approvals', 'name', 'notes', 'scenes', 'settings']);
  });

  it('sends the version the edit knew, not one that came since', async () => {
    const { autosave, save } = setup();
    autosave.push({ ...edit('A'), knownVersionId: 'v1' });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save.mock.calls[0]?.[0]).toEqual({ ...edit('A'), knownVersionId: 'v1' });
  });

  it('refuses a blank name without sending', async () => {
    const { autosave, save, states } = setup();
    autosave.push(edit('  '));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    expect(states.at(-1)).toEqual({ kind: 'refused', message: 'Give the storyboard a name to save it.' });
  });

  it('refuses a title of 201 characters and names the field', async () => {
    const { autosave, save, states } = setup();
    autosave.push({ ...edit('A'), scenes: [{ id: 'scene-1', title: 'x'.repeat(201), shows: '', speech: '' }] });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    const last = states.at(-1);
    expect(last?.kind === 'refused' && last.message).toContain('scenes.0.title');
  });

  it.each([
    ['notes', { notes: Array.from({ length: MAX_NOTES + 1 }, (_, n) => ({ id: `n-${n}`, scope: 'story', versionId: 'v1', text: 'Calmer', at: AT })) }, 'Not saved: a storyboard can have 2,000 notes in all its versions. Delete some.'],
    ['approvals', { approvals: Array.from({ length: MAX_APPROVALS + 1 }, (_, n) => ({ versionId: 'v1', frameId: `p${n}`, at: AT })) }, 'Not saved: a storyboard can have 4,000 approved frames in all its versions. Take some approvals back.'],
  ])('says what to do when both sides together have too many %s', async (_what, lists, message) => {
    const { autosave, save, states } = setup();
    autosave.push(edit('A', lists));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    expect(states.at(-1)).toEqual({ kind: 'refused', message });
  });

  it('keeps a failed edit until retry or a new push', async () => {
    const { autosave, save, states } = setup([{ kind: 'failed', message: 'Down.' }]);
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(states.at(-1)).toEqual({ kind: 'failed', message: 'Down.' });
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 5);
    expect(save).toHaveBeenCalledTimes(1);
    autosave.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0].name).toBe('A');
    expect(states.at(-1)).toEqual({ kind: 'saved' });
  });

  it('sends a new push after a failure', async () => {
    const { autosave, save } = setup([{ kind: 'failed', message: 'Down.' }]);
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    autosave.push(edit('B'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('stops for good when the storyboard is gone', async () => {
    const { autosave, save, states } = setup([{ kind: 'missing' }]);
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(states.at(-1)).toEqual({ kind: 'gone' });
    expect([autosave.hasUnsaved(), autosave.isSaved()]).toEqual([false, false]);
    autosave.push(edit('B'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 2);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('shows a refusal of the route and sends again on the next edit', async () => {
    const { autosave, save, states } = setup([{ kind: 'refused', message: 'The storyboard is not valid.' }]);
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(states.at(-1)).toEqual({ kind: 'refused', message: 'The storyboard is not valid.' });
    autosave.push(edit('B'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('flush sends a waiting edit at once and resolves after it', async () => {
    const { autosave, save, onSaved } = setup();
    autosave.push(edit('A'));
    await autosave.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('flush passes keepalive on', async () => {
    const { autosave, save } = setup();
    autosave.push(edit('A'));
    await autosave.flush({ keepalive: true });
    expect(save.mock.calls[0]?.[1]).toEqual({ keepalive: true });
  });

  it('knows whether anything is unsaved', async () => {
    const { autosave } = setup([{ kind: 'failed', message: 'Down.' }]);
    expect(autosave.hasUnsaved()).toBe(false);
    autosave.push(edit('A'));
    expect(autosave.hasUnsaved()).toBe(true);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosave.hasUnsaved()).toBe(true);
    autosave.retry();
    await vi.advanceTimersByTimeAsync(0);
    expect([autosave.hasUnsaved(), autosave.isSaved()]).toEqual([false, true]);
    autosave.push(edit(' '));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(autosave.hasUnsaved()).toBe(true);
  });

  it('on dispose sends a waiting edit at once and stays silent', async () => {
    const { autosave, save, states, onSaved } = setup();
    autosave.push(edit('A'));
    const before = states.length;
    autosave.dispose();
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(states).toHaveLength(before);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('asks for the edit when it is sent: after the delay, on retry and on dispose', async () => {
    let name = 'Typed';
    const save = vi
      .fn<(edit: StoryboardEdit, options: { keepalive: boolean }) => Promise<SaveResult>>()
      .mockResolvedValueOnce({ kind: 'failed', message: 'Down.' })
      .mockResolvedValue({ kind: 'ok', doc: storedDoc() });
    const prepare = vi.fn((pushed: StoryboardEdit) => ({ ...pushed, name, base: { name: 'Before' } }));
    const autosave = createAutosave({ save, prepare, onState: () => undefined, onSaved: () => undefined });
    autosave.push(edit('A'));
    expect(prepare).not.toHaveBeenCalled();
    name = 'After the delay';
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    name = 'On retry';
    autosave.retry();
    await vi.advanceTimersByTimeAsync(0);
    autosave.push(edit('B'));
    name = 'On dispose';
    autosave.dispose();
    expect(save.mock.calls.map(([sent]) => sent.name)).toEqual(['After the delay', 'On retry', 'On dispose']);
    expect(save.mock.calls[0]?.[0]).toMatchObject({ base: { name: 'Before' } });
  });

  it('checks the edit it was given, not the one pushed', async () => {
    const save = vi.fn(async (): Promise<SaveResult> => ({ kind: 'ok', doc: storedDoc() }));
    const states: SaveState[] = [];
    const autosave = createAutosave({ save, prepare: (pushed) => ({ ...pushed, name: ' ' }), onState: (state) => states.push(state), onSaved: () => undefined });
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).not.toHaveBeenCalled();
    expect(states.at(-1)?.kind).toBe('refused');
  });

  it('counts a conflict as unsaved, and tries again with the next push', async () => {
    const { autosave, save, states } = setup([{ kind: 'conflict', parts: ['name'] }]);
    autosave.push(edit('A'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(states.at(-1)).toEqual({ kind: 'conflict', parts: ['name'] });
    expect([autosave.hasUnsaved(), autosave.isSaved()]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS * 5);
    expect(save).toHaveBeenCalledTimes(1);
    autosave.push(edit('B'));
    await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(2);
    expect([autosave.hasUnsaved(), autosave.isSaved()]).toEqual([false, true]);
  });
});
