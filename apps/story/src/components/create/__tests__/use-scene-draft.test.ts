// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draftScenes, EMPTY_DRAFT, withStart, withTick, withTitle, type DraftScene, type DraftSentence } from '@/lib/scene-draft';
import { readDraft } from '@/lib/scene-draft-store';
import type { SceneVoiceChanges, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { useSceneDraft } from '../use-scene-draft';
import { voiceViewOf } from './voice-state';

const REFUSED = 'The recordings have changed.';
const sentence = (recordingId: string, index: number): DraftSentence => ({
  id: `${recordingId}:${index}-${index}`,
  heard: `Sentence ${index} of ${recordingId}.`,
  before: '\n',
  part: { recordingId, fromSeconds: index, toSeconds: index + 1 },
  pauseSeconds: 0,
  isStart: index === 0,
});
const SENTENCES = [sentence('r1', 0), sentence('r1', 1), sentence('r2', 0)];
const oldScenes = (count: number): StoryboardScene[] => Array.from({ length: count }, (_, index) => ({ id: `scene-old${index}`, title: `Old ${index}`, shows: '', speech: 'Hello.' }));

/** The hook on a script in React state. The voice answers when the test says so. */
function show({ scenes: first = oldScenes(2), view = voiceViewOf({}) }: { scenes?: StoryboardScene[]; view?: VoiceView } = {}) {
  const log: string[] = [];
  const answers: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const changeScenes = vi.fn((_changes: SceneVoiceChanges) => {
    log.push('voice');
    return new Promise<void>((resolve, reject) => answers.push({ resolve, reject }));
  });
  const saves: (() => void)[] = [];
  /** The server has the script. */
  const save = (): void => act(() => saves.splice(0).forEach((done) => done()));
  const hook = renderHook(() => {
    const [scenes, setScenes] = useState(first);
    const update = (change: (all: StoryboardScene[]) => StoryboardScene[]): void => {
      log.push('script');
      setScenes(change);
    };
    return { scenes, setScenes, state: useSceneDraft({ storyboardId: 'plan', scenes, update, voice: { view, changeScenes }, whenSaved: (done) => void saves.push(done) }) };
  });
  const now = () => hook.result.current;
  const drafted = (): DraftScene[] => draftScenes(SENTENCES, now().state.draft);
  const press = (scenes = drafted()): Promise<string | null> => {
    let made: Promise<string | null> = Promise.resolve(null);
    act(() => void (made = now().state.make(scenes)));
    return made;
  };
  const answer = (error?: Error): Promise<void> => act(async () => (error === undefined ? answers.shift()?.resolve() : answers.shift()?.reject(error)));
  return { ...hook, now, log, changeScenes, press, answer, save };
}
const changeDraft = (page: ReturnType<typeof show>): void =>
  act(() => page.now().state.change((draft) => withTitle(withStart(draft, 'r1:1-1', true), 'r1:1-1', 'Second')));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('the draft', () => {
  it('is there after a new mount', () => {
    const page = show();
    expect(page.now().state).toMatchObject({ draft: EMPTY_DRAFT, isMaking: false, message: null });
    changeDraft(page);
    const { draft } = page.now().state;
    page.unmount();
    expect(show().now().state.draft).toEqual(draft);
    expect(draft.titles).toEqual({ 'r1:1-1': 'Second' });
  });
});

describe('making scenes', () => {
  it('asks the voice first, then adds the scenes after the old ones', async () => {
    const old = oldScenes(2);
    const page = show({ scenes: old });
    changeDraft(page);
    act(() => page.now().state.change((draft) => withTick(withStart(draft, 'r9:4-6', true), 'r1', true)));
    const made = page.press();
    expect(page.log).toEqual(['voice']);
    expect(page.now().state.isMaking).toBe(true);
    expect(page.now().scenes).toBe(old);
    await page.answer();

    expect(page.log).toEqual(['voice', 'script']);
    const { scenes, state } = page.now();
    expect(scenes.slice(0, 2).every((scene, index) => scene === old[index])).toBe(true);
    expect(scenes.slice(2).map(({ title, speech }) => [title, speech])).toEqual([['', 'Sentence 0 of r1.'], ['Second', 'Sentence 1 of r1.'], ['', 'Sentence 0 of r2.']]);
    expect(await made).toBe(scenes[2].id);
    expect(page.changeScenes.mock.calls[0][0]).toEqual(
      Object.fromEntries(scenes.slice(2).map(({ id }, index) => [id, { own: [SENTENCES[index].part], use: 'own' }])),
    );
    // Until the script is saved only the ticks are gone.
    expect(state.draft).toEqual({ ticks: {}, starts: { 'r1:1-1': true, 'r9:4-6': true }, titles: { 'r1:1-1': 'Second' }, texts: {} });
    page.save();
    // Only what belongs to a recording that was not used is left.
    const left = page.now().state;
    expect(left).toMatchObject({ draft: { ...EMPTY_DRAFT, starts: { 'r9:4-6': true } }, isMaking: false, message: null });
    page.unmount();
    expect(show().now().state.draft).toEqual(left.draft);
  });

  it('keeps what the author does with the same recording before the script is saved', async () => {
    const page = show();
    changeDraft(page);
    act(() => page.now().state.change((draft) => withTitle(draft, 'r2:0-0', 'Other')));
    const made = page.press();
    await page.answer();
    await made;
    act(() => page.now().state.change((draft) => withTitle(withTick(draft, 'r1', true), 'r1:1-1', 'Again')));
    page.save();
    expect(page.now().state.draft).toEqual({ ticks: { r1: true }, starts: { 'r1:1-1': true }, titles: { 'r1:1-1': 'Again' }, texts: {} });
  });

  it('keeps the ticks in the browser until the script is saved, also through other changes', async () => {
    const page = show();
    act(() => page.now().state.change((draft) => withTick(withTick(draft, 'r1', true), 'r2', true)));
    const made = page.press();
    await page.answer();
    await made;
    act(() => page.now().state.change((draft) => withTick(withTitle(draft, 'r9:0-0', 'Other'), 'r2', false)));
    const kept = () => readDraft(window.localStorage, 'plan').ticks;
    expect(page.now().state.draft.ticks).toEqual({ r2: false });
    expect(kept()).toEqual({ r1: true, r2: false });
    page.save();
    expect(kept()).toEqual({ r2: false });
    expect(page.now().state.draft.ticks).toEqual({ r2: false });
  });

  it('changes nothing when the voice refuses, and works at the next press', async () => {
    const page = show();
    changeDraft(page);
    const { draft } = page.now().state;
    const refused = page.press();
    await page.answer(new Error(REFUSED));
    expect(await refused).toBeNull();
    expect(page.now().state).toMatchObject({ draft, isMaking: false, message: REFUSED });
    expect(page.log).toEqual(['voice']);

    const made = page.press();
    expect(page.now().state.message).toBeNull();
    await page.answer();
    expect(await made).not.toBeNull();
    expect(page.now().scenes).toHaveLength(5);
  });

  it('gives ids that neither the script nor a deleted scene has', async () => {
    const random = vi.spyOn(crypto, 'randomUUID');
    (['aaaaaaaa', 'bbbbbbbb', 'cccccccc'] as const).forEach((start) => random.mockReturnValueOnce(`${start}-0000-4000-8000-000000000000`));
    const page = show({ scenes: [{ ...oldScenes(1)[0], id: 'scene-aaaaaaaa' }], view: voiceViewOf({ 'scene-bbbbbbbb': {} }) });
    void page.press(draftScenes([SENTENCES[0]], EMPTY_DRAFT));
    expect(Object.keys(page.changeScenes.mock.calls[0][0])).toEqual(['scene-cccccccc']);
    await page.answer();
  });

  it('does nothing at a second press, nor for no scenes, and keeps the draft as it is meanwhile', async () => {
    const page = show();
    const made = page.press();
    expect(await page.press()).toBeNull();
    changeDraft(page);
    expect(page.now().state.draft).toEqual(EMPTY_DRAFT);
    await page.answer();
    await made;
    expect(page.log).toEqual(['voice', 'script']);
    expect(await page.press([])).toBeNull();
    expect(page.changeScenes).toHaveBeenCalledTimes(1);
  });

  it('refuses more than 40 scenes, before the voice is asked and after its answer', async () => {
    const tooMany = 'That makes 41 scenes with the 39 you have. A storyboard holds at most 40, so join some.';
    const full = show({ scenes: oldScenes(39) });
    expect(await full.press()).toBeNull();
    await act(async () => undefined);
    expect([full.now().state.message, full.log]).toEqual([tooMany, []]);

    const page = show({ scenes: oldScenes(38) });
    const made = page.press();
    act(() => page.now().setScenes(oldScenes(39)));
    await page.answer();
    expect(await made).toBeNull();
    expect([page.now().state.message, page.log]).toEqual([tooMany, ['voice']]);
    changeDraft(page);
    expect(page.now().state.message).toBeNull();
  });

  it('adds nothing when the page is gone before the answer', async () => {
    const page = show();
    changeDraft(page);
    const { draft } = page.now().state;
    const made = page.press();
    page.unmount();
    await page.answer();
    expect(await made).toBeNull();
    expect(page.log).toEqual(['voice']);
    expect(show().now().state.draft).toEqual(draft);
  });
});
