// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProposalAnswer, ProposalRequest } from '@/lib/scene-proposal';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { EMPTY_VOICE, type VoiceView } from '@/lib/story-voice';
import { StoryboardStudio } from '../StoryboardStudio';
import { button, draftScene, draftTitle, TWO_RECORDINGS } from './draft-host';
import { DOC_ID, fakeApi, jsonResponse, savedIn, storedDoc } from './fake-api';

configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const DOC = `/api/storyboards/${DOC_ID}`;
const ROUTE = '/api/scene-proposal';
const SCRIPT = 'Every month we lose two days. Nobody knows why.\n\nThe new board shows it. We see it at once.';
const OTHER = 'Another story starts. It has two sentences.';
const OLD: StoryboardScene = { id: 'scene-old', title: 'Old one', shows: '', speech: 'Hello.' };
const answerOf = (...scenes: [string, number][]): ProposalAnswer => ({ scenes: scenes.map(([title, first]) => ({ title, first })), answers: 1, provider: 'ollama', model: 'qwen', costUsd: 0, seconds: 3 });

function studio(scenes: StoryboardScene[] = [], view: VoiceView = { voice: EMPTY_VOICE, transcripts: {} }) {
  const store = { isFull: false, doc: storedDoc({ versions: [], currentVersionId: null, scenes }) };
  const waiting: ((response: Response) => void)[] = [];
  const api = fakeApi({
    [`GET ${DOC}`]: () => jsonResponse({ doc: store.doc }),
    [`PUT ${DOC}`]: (init) => {
      if (store.isFull) return jsonResponse({ error: 'No room.' }, 500);
      store.doc = { ...savedIn(store.doc, init), updatedAt: new Date().toISOString() };
      return jsonResponse({ doc: store.doc });
    },
    [`GET ${DOC}/voice`]: () => jsonResponse(view),
    [`GET ${DOC}/voice/generate`]: () => jsonResponse({ run: null }),
    'GET /api/storyboard-examples': () => jsonResponse({ examples: [] }),
    [`GET ${ROUTE}`]: () => jsonResponse({ model: 'OpenAI · GPT-6.2 Sol', isLocal: false, usd: null, problem: null }),
    [`POST ${ROUTE}`]: () => new Promise<Response>((resolve) => waiting.push(resolve)),
  });
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 2 }));
  return {
    store,
    user: userEvent.setup(),
    writes: () => api.calls.filter(({ method }) => method !== 'GET').map(({ method, path }) => `${method} ${path}`),
    asked: () => api.calls.filter(({ method, path }) => method === 'POST' && path === ROUTE).map(({ body }) => body as ProposalRequest),
    answer: (value: ProposalAnswer) => act(async () => waiting.shift()?.(jsonResponse(value))),
  };
}
type User = ReturnType<typeof userEvent.setup>;

const box = () => screen.getByLabelText<HTMLTextAreaElement>('Script text');
const heading = () => screen.queryByRole('heading', { name: 'Scenes from your script' });
const split = (user: User) => user.click(button('Split into scenes')!);
async function paste(user: User, text: string) {
  await screen.findByLabelText('Script text');
  await user.clear(box());
  await user.click(box());
  await user.paste(text);
}
async function open(user: User, text = SCRIPT) {
  await paste(user, text);
  await split(user);
}
const propose = async (user: User) => {
  await waitFor(() => expect(button('Propose scenes')?.disabled).toBe(false));
  await user.click(button('Propose scenes')!);
};
const step = (user: User, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('Split into scenes', () => {
  it.each([
    ['', 'Paste a script first.'],
    ['  \n ', 'Paste a script first.'],
    ['Hello.\n# A title\nWords.', 'This script has scenes already. Use "Read into scenes".'],
    ['> A board\nWords.', 'This script has scenes already. Use "Read into scenes".'],
    ['\u00a0# A title\nWords.', 'This script has scenes already. Use "Read into scenes".'],
    ['\ufeff> A board\nWords.', 'This script has scenes already. Use "Read into scenes".'],
  ])('refuses %j', async (text, problem) => {
    const { user } = studio();
    await screen.findByLabelText('Script text');
    if (text !== '') await paste(user, text);
    await split(user);
    expect(screen.getByRole('alert').textContent).toBe(problem);
    expect(heading()).toBeNull();
  });

  it('shows one scene without a sound, time or word about what was heard', async () => {
    const { user } = studio();
    await open(user);
    expect(document.activeElement).toBe(heading());
    expect(within(draftScene(1)).getAllByRole('listitem')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: /^Play/ })).toBeNull();
    expect(within(draftScene(1)).getAllByRole('listitem').some((item) => /\d:\d\d/.test(item.textContent ?? ''))).toBe(false);
    await user.click(button('Nobody knows why.')!);
    await user.keyboard(' Not even purple elephants.');
    expect(screen.getByText('Before: Nobody knows why.')).toBeTruthy();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Before: Nobody knows why.')).toBeTruthy();
    expect(screen.queryByText(/Heard:|You corrected|sound|recording/)).toBeNull();
  });

  it('makes the scenes after those that are there, with one PUT and nothing for the voice', async () => {
    const { user, store, writes } = studio([OLD]);
    await user.click(await screen.findByRole('button', { name: 'Import or copy the script' }));
    await open(user);
    await user.click(button('Start a scene here: We see it at once.')!);
    await user.keyboard('At once');
    await user.click(button('Make 2 scenes')!);

    expect(await screen.findByText('2 scenes were added from your script.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Title')));
    await waitFor(() => expect(store.doc.scenes).toHaveLength(3));
    expect(store.doc.scenes[0]).toEqual(OLD);
    expect(store.doc.scenes.slice(1).map(({ title, speech }) => [title, speech])).toEqual([
      ['', 'Every month we lose two days. Nobody knows why.\n\nThe new board shows it.'],
      ['At once', 'We see it at once.'],
    ]);
    expect(writes()).toEqual([`PUT ${DOC}`]);

    // The box is empty, and the same script begins anew.
    await user.click(button('Import or copy the script')!);
    expect(box().value).toBe('');
    await open(user);
    expect(button('Make 1 scene')).not.toBeNull();
  });

  it('leads back to the text, keeps the draft for the same text and drops it for another', async () => {
    const { user } = studio();
    await open(user);
    await user.click(button('Start a scene here: We see it at once.')!);
    await user.keyboard('At once');
    await user.click(button('Back')!);
    expect(box().value).toBe(SCRIPT);
    expect(document.activeElement).toBe(button('Split into scenes'));
    await step(user, /Brief/);
    await step(user, /Script/);
    await split(user);
    expect(draftTitle(2).value).toBe('At once');
    await user.click(button('Back')!);
    await open(user, OTHER);
    expect(button('Make 1 scene')).not.toBeNull();
    expect(draftTitle(1).value).toBe('');
    // Nothing of it is kept in the browser.
    expect(Object.keys(window.localStorage).some((key) => key.includes('scene-draft'))).toBe(false);
  });

  it('keeps the draft until the script is saved, and one that is opened again after that too', async () => {
    const { user, store } = studio();
    store.isFull = true;
    const makeTwo = async () => {
      await user.click(button('Start a scene here: We see it at once.')!);
      await user.keyboard('At once');
      await user.click(button('Make 2 scenes')!);
      await screen.findByText(/Not saved/);
    };
    const again = async () => {
      await user.click(button('Import or copy the script')!);
      await open(user);
    };
    await open(user);
    await makeTwo();
    await again();
    expect(draftTitle(2).value).toBe('At once');
    store.isFull = false;
    await user.click(button('Retry')!);
    await screen.findByText('Saved');
    expect(store.doc.scenes).toHaveLength(2);
    expect(draftTitle(2).value).toBe('At once');
  });

  it('goes back to the page to import in a story with scenes', async () => {
    const { user } = studio([OLD]);
    await user.click(await screen.findByRole('button', { name: 'Import or copy the script' }));
    await open(user);
    await user.click(button('Back')!);
    expect(screen.getByRole('heading', { name: 'Import or copy the script' })).toBeTruthy();
    expect(document.activeElement).toBe(button('Split into scenes'));
  });
});

describe('Propose scenes for a script', () => {
  it('fills the page, and the scenes are made', async () => {
    const { user, store, asked, writes, answer } = studio();
    await open(user);
    await propose(user);
    expect(asked()[0].sentences).toHaveLength(4);
    expect(asked()[0].sentences.every(({ pauseSeconds, startsRecording }) => pauseSeconds === 0 && !startsRecording)).toBe(true);
    expect(draftTitle(1).disabled).toBe(true);
    await answer(answerOf(['Lost days', 1], ['The board', 3]));
    expect(screen.getByText('2 scenes proposed (3 s). Change what does not fit.')).toBeTruthy();
    expect(document.activeElement).toBe(draftTitle(1));
    expect(screen.getByText('The words go to OpenAI · GPT-6.2 Sol. It gives titles and starts of scenes; your words stay as they are.')).toBeTruthy();
    await user.click(button('Make 2 scenes')!);
    await waitFor(() => expect(store.doc.scenes.map(({ title, speech }) => [title, speech])).toEqual([
      ['Lost days', 'Every month we lose two days. Nobody knows why.'],
      ['The board', 'The new board shows it. We see it at once.'],
    ]));
    expect(writes()).toEqual([`POST ${ROUTE}`, `PUT ${DOC}`]);
  });

  it('never puts the answer for one script into another', async () => {
    const { user, answer } = studio();
    await open(user);
    await propose(user);
    await user.click(button('Back')!);
    await open(user, OTHER);
    expect(screen.queryByText('Finding the scenes…')).toBeNull();
    await answer(answerOf(['Lost days', 1], ['The board', 2]));
    expect(button('Make 1 scene')).not.toBeNull();
    expect(draftTitle(1).value).toBe('');
    expect(screen.queryByText(/scenes proposed/)).toBeNull();
  });

  it('goes on while the page is closed, and the page of the recordings waits for it', async () => {
    const { user } = studio([], TWO_RECORDINGS);
    await open(user);
    await propose(user);
    await user.click(button('Back')!);
    await user.click(button('Start from recordings')!);
    expect(await screen.findByText('Scenes are being proposed for your script now. Wait until they are there.')).toBeTruthy();
    expect([button('Propose scenes')?.disabled, button('Make 2 scenes')?.disabled]).toEqual([true, false]);
    await user.click(button('Back')!);
    await split(user);
    expect(screen.getByText('Finding the scenes…')).toBeTruthy();
    expect(button('Make 1 scene')?.disabled).toBe(true);
  });
});
