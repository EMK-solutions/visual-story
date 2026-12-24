// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { draftStorageKey } from '@/lib/scene-draft-store';
import { withSceneChanges, type SceneVoiceChanges, type VoiceView } from '@/lib/story-voice';
import type { StoryboardDoc, StoryboardScene } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import { button, draftSentences, draftTitle, HEARD, TWO_RECORDINGS } from './draft-host';
import { DOC_ID, fakeApi, jsonResponse, savedIn, storedDoc } from './fake-api';
import { generatedOf } from './recordings-state';
import { partOf } from './spoken-scenes';

// The autosave waits 800 ms before it saves.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const DOC = `/api/storyboards/${DOC_ID}`;
const OLD: StoryboardScene[] = [{ id: 'scene-old1', title: 'Old one', shows: '', speech: 'Hello.' }, { id: 'scene-old2', title: 'Old two', shows: '', speech: 'Hello.' }];
const GENERATED = { generated: [partOf('r9', 0, 5)], use: 'generated' as const };

interface Store {
  doc: StoryboardDoc;
  view: VoiceView;
  /** The next PATCH, or the next PUT, fails. */
  failing: 'PATCH' | 'PUT' | null;
}

/** The studio against a small store that keeps the script and the voice. */
function studio(over: Partial<Store> = {}) {
  const store: Store = { doc: storedDoc({ versions: [], currentVersionId: null, scenes: [] }), view: TWO_RECORDINGS, failing: null, ...over };
  const fails = (method: Store['failing']): boolean => {
    if (store.failing !== method) return false;
    store.failing = null;
    return true;
  };
  const api = fakeApi({
    [`GET ${DOC}`]: () => jsonResponse({ doc: store.doc }),
    [`PUT ${DOC}`]: (init) => {
      if (fails('PUT')) return jsonResponse({ error: 'No room.' }, 500);
      store.doc = { ...savedIn(store.doc, init), updatedAt: new Date().toISOString() };
      return jsonResponse({ doc: store.doc });
    },
    [`GET ${DOC}/voice`]: () => jsonResponse(store.view),
    [`GET ${DOC}/voice/generate`]: () => jsonResponse({ run: null }),
    [`PATCH ${DOC}/voice`]: (init) => {
      if (fails('PATCH')) return jsonResponse({ error: 'The recordings have changed.' }, 409);
      const { scenes } = JSON.parse(String(init?.body)) as { scenes: SceneVoiceChanges };
      store.view = { ...store.view, voice: withSceneChanges(store.view.voice, scenes) };
      return jsonResponse({ voice: store.view.voice });
    },
  });
  const open = () => render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 2 }));
  const writes = () => api.calls.map(({ method }) => method).filter((method) => method === 'PUT' || method === 'PATCH');
  return { store, open, writes, page: open(), user: userEvent.setup() };
}
type User = ReturnType<typeof userEvent.setup>;

const start = async (user: User) => user.click(await screen.findByRole('button', { name: 'Start from recordings' }));
const items = () => within(within(screen.getByRole('navigation', { name: 'Scenes' })).getByRole('list')).getAllByRole('button').map((item) => item.textContent);
const keptDraft = () => window.localStorage.getItem(draftStorageKey(DOC_ID));
const saved = async () => screen.findByText('Saved');
const step = (user: User, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));

/** One more scene, a title and a corrected word. */
async function draft(user: User) {
  await screen.findByRole('button', { name: 'Make 2 scenes' });
  await user.click(button(`Start a scene here: ${HEARD[1]}`)!);
  await user.keyboard('Taxis');
  await user.click(button(HEARD[3])!);
  await user.clear(screen.getByRole('textbox', { name: 'Correct the words' }));
  await user.keyboard('Purple storms touch clouds.{Enter}');
}

// The samples of the Brief are drawn on a stage that measures itself.
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('a story that starts from recordings', () => {
  it('has its scenes with their voice at once, and nothing before the press', async () => {
    const { store, writes, user } = studio();
    await start(user);
    await draft(user);
    expect(writes()).toEqual([]);
    await user.click(button('Make 3 scenes')!);

    expect(await screen.findByText('3 scenes were added from your recordings.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Title')));
    expect(screen.getByLabelText<HTMLTextAreaElement>('What is said').value).toBe(HEARD[0]);
    expect(items().map((text) => /My voice|\d+ words? differs?/.exec(text ?? '')?.[0])).toEqual(['My voice', 'My voice', '1 word differs']);
    await waitFor(() => expect(store.doc.scenes).toHaveLength(3));
    expect(writes()).toEqual(['PATCH', 'PUT']);
    expect(store.doc.scenes.map(({ title, speech }) => [title, speech])).toEqual([['', HEARD[0]], ['Taxis', HEARD[1]], ['', `${HEARD[2]}\nPurple storms touch clouds.`]]);
    expect(store.doc.scenes.map(({ id }) => store.view.voice.scenes[id])).toEqual([[partOf('r1', 0, 2)], [partOf('r1', 2, 4)], [partOf('r2', 0, 4.5)]].map((own) => ({ own, use: 'own' })));

    // Opened again: the recordings are in use now.
    await user.click(button(/^Voice/)!);
    await user.click(button('Make scenes from recordings')!);
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').map(({ checked }) => checked)).toEqual([false, false]);
  });

  it('keeps the draft through another step and a new mount', async () => {
    const { page, open, user, writes } = studio();
    await start(user);
    await draft(user);
    await step(user, /Brief/);
    await step(user, /Script/);
    await start(user);
    const isAsDrafted = () => {
      expect(draftSentences().map((sentences) => sentences.length)).toEqual([1, 1, 2]);
      expect(draftTitle(2).value).toBe('Taxis');
      expect(button('Purple storms touch clouds.')).not.toBeNull();
    };
    isAsDrafted();
    page.unmount();
    open();
    await start(user);
    await screen.findByRole('button', { name: 'Make 3 scenes' });
    isAsDrafted();
    expect(writes()).toEqual([]);
  });
});

describe('a story that has scenes', () => {
  it('keeps them and their voice, and the new ones come after them', async () => {
    const view = { ...TWO_RECORDINGS, voice: { ...TWO_RECORDINGS.voice, recordings: [...TWO_RECORDINGS.voice.recordings.filter(({ id }) => id !== 'r9'), { ...generatedOf('r9') }], scenes: { 'scene-old1': GENERATED, 'scene-old2': GENERATED } } };
    const { store, user } = studio({ doc: storedDoc({ versions: [], currentVersionId: null, scenes: OLD }), view });
    await user.click(await screen.findByRole('button', { name: 'Voice · 2 of 2 scenes' }));
    await user.click(button('Make scenes from recordings')!);
    await user.click(await screen.findByRole('button', { name: 'Make 2 scenes' }));
    await waitFor(() => expect(store.doc.scenes).toHaveLength(4));
    expect(store.doc.scenes.slice(0, 2)).toEqual(OLD);
    expect(store.view.voice.scenes).toMatchObject({ 'scene-old1': GENERATED, 'scene-old2': GENERATED });
    expect(items().map((text) => /My voice|Generated voice/.exec(text ?? '')?.[0])).toEqual(['Generated voice', 'Generated voice', 'My voice', 'My voice']);
  });
});

describe('when something fails', () => {
  it('changes nothing without the voice, and the next press makes the scenes once', async () => {
    const { store, writes, user } = studio({ failing: 'PATCH' });
    await start(user);
    await draft(user);
    await user.click(button('Make 3 scenes')!);
    expect((await screen.findByRole('alert')).textContent).toBe('The recordings have changed.');
    expect(draftTitle(2).value).toBe('Taxis');
    expect(writes()).toEqual(['PATCH']);
    // It goes when a sentence is opened, not when its field is left by the press.
    await waitFor(() => expect(button(HEARD[0])?.disabled).toBe(false));
    await user.click(button(HEARD[0])!);
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(await waitFor(() => {
      const make = button('Make 3 scenes')!;
      expect(make.disabled).toBe(false);
      return make;
    }));
    await waitFor(() => expect(store.doc.scenes).toHaveLength(3));
    expect(writes()).toEqual(['PATCH', 'PATCH', 'PUT']);
    expect(items()).toHaveLength(3);
  });

  it('says Not saved for the script, and Retry saves it', async () => {
    const { store, user } = studio({ failing: 'PUT' });
    await start(user);
    await user.click(await screen.findByRole('button', { name: 'Make 2 scenes' }));
    await screen.findByText(/Not saved/);
    expect([store.doc.scenes.length, Object.keys(store.view.voice.scenes).length]).toEqual([0, 2]);
    await user.click(button('Retry')!);
    await saved();
    expect(store.doc.scenes.map(({ id }) => id)).toEqual(Object.keys(store.view.voice.scenes));
  });

  it('has the draft again after a reload when the script was not saved', async () => {
    const { store, page, open, user } = studio({ failing: 'PUT' });
    await start(user);
    await draft(user);
    await user.click(button('Make 3 scenes')!);
    await screen.findByText(/Not saved/);
    page.unmount();
    open();
    await start(user);
    await screen.findByRole('button', { name: 'Make 3 scenes' });
    expect(draftTitle(2).value).toBe('Taxis');
    expect(button('Purple storms touch clouds.')).not.toBeNull();
    await user.click(button('Make 3 scenes')!);
    await waitFor(() => expect(store.doc.scenes).toHaveLength(3));
    expect(items()).toHaveLength(3);
    // The voice of the first try is there and belongs to no scene.
    expect(Object.keys(store.view.voice.scenes)).toHaveLength(6);
    await waitFor(() => expect(keptDraft()).toBeNull());
  });

  it('ticks a recording again after a reload, also one that an older scene uses', async () => {
    const view = { ...TWO_RECORDINGS, voice: { ...TWO_RECORDINGS.voice, scenes: { 'scene-old1': { own: [partOf('r1', 0, 2)], use: 'own' as const } } } };
    const { store, page, open, user } = studio({ doc: storedDoc({ versions: [], currentVersionId: null, scenes: OLD }), view, failing: 'PUT' });
    const openDraft = async () => {
      await user.click(await screen.findByRole('button', { name: /^Voice/ }));
      await user.click(await screen.findByRole('button', { name: 'Make scenes from recordings' }));
    };
    const ticks = () => screen.getAllByRole<HTMLInputElement>('checkbox').map(({ checked }) => checked);
    await openDraft();
    expect(ticks()).toEqual([false, true]);
    await user.click(screen.getAllByRole('checkbox')[0]);
    await user.click(await screen.findByRole('button', { name: 'Make 2 scenes' }));
    await screen.findByText(/Not saved/);
    page.unmount();
    open();
    await openDraft();
    expect(ticks()).toEqual([true, true]);
    await user.click(await screen.findByRole('button', { name: 'Make 2 scenes' }));
    await waitFor(() => expect(store.doc.scenes).toHaveLength(4));
    await waitFor(() => expect(keptDraft()).toBeNull());
  });

  it('keeps the draft until Retry has saved the script, and makes no scene twice', async () => {
    const { store, user } = studio({ failing: 'PUT' });
    await start(user);
    await draft(user);
    await user.click(button('Make 3 scenes')!);
    await screen.findByText(/Not saved/);
    expect(keptDraft()).toContain('Taxis');
    await user.click(button('Retry')!);
    await saved();
    expect(store.doc.scenes).toHaveLength(3);
    expect(items()).toHaveLength(3);
    expect(keptDraft()).toBeNull();
  });
});
