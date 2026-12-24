// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProposalAnswer, ProposalEstimate, ProposalRequest } from '@/lib/scene-proposal';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { EditionSummary } from '@/lib/story-editions';
import { StoryboardStudio } from '../StoryboardStudio';
import { proposalCostWords, unnamedWhereWords, unusableWords } from '../proposal-words';
import { button, draftSentences, draftTitle, HEARD, TWO_RECORDINGS } from './draft-host';
import { DOC_ID, ORIGINAL, fakeApi, jsonResponse, storedDoc } from './fake-api';
import { saidView } from './spoken-scenes';

configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const DOC = `/api/storyboards/${DOC_ID}`;
const ROUTE = '/api/scene-proposal';
const ESTIMATE: ProposalEstimate = { model: 'OpenAI · GPT-6.2 Sol', isLocal: false, usd: { from: 0.01, to: 0.05 }, problem: null };
const ANSWER: ProposalAnswer = { scenes: [{ title: 'Fruit', first: 1 }, { title: 'The sea', first: 3 }, { title: 'Hills', first: 4 }], answers: 1, provider: 'openai', model: 'gpt-6.2-sol', costUsd: 0.02, seconds: 14.2 };
const WHAT = 'It gives titles and starts of scenes; your words stay as they are.';
const REPLACE = 'Replace the scenes and titles on this page? Your corrected words stay.';

interface Options {
  estimate?: ProposalEstimate | string;
  /** The answer of the model; left out: the test gives it with `answer`. */
  answer?: ProposalAnswer | string;
  scenes?: StoryboardScene[];
  view?: typeof TWO_RECORDINGS;
  editions?: EditionSummary[];
}

function studio({ estimate = ESTIMATE, answer, scenes = [], view = TWO_RECORDINGS, editions = [ORIGINAL] }: Options = {}) {
  const base = storedDoc({ versions: [], currentVersionId: null, scenes });
  const doc = { ...base, settings: { ...base.settings, model: { provider: 'openai', model: 'gpt-6.2-sol' } } };
  const waiting: ((response: Response) => void)[] = [];
  const reply = (value: object | string): Response => (typeof value === 'string' ? jsonResponse({ error: value }, 502) : jsonResponse(value));
  const api = fakeApi({
    [`GET ${DOC}`]: (_init, url) => jsonResponse({ doc, editionId: new URL(url, 'http://localhost').searchParams.get('edition') ?? 'e1', editions }),
    [`GET ${DOC}/editions`]: () => jsonResponse({ editions: editions.map((edition) => ({ ...edition, outdated: null, isLookNew: null })) }),
    [`GET ${DOC}/voice`]: () => jsonResponse(view),
    [`GET ${DOC}/voice/generate`]: () => jsonResponse({ run: null }),
    [`GET ${ROUTE}`]: () => reply(estimate),
    [`POST ${ROUTE}`]: () => (answer === undefined ? new Promise<Response>((resolve) => waiting.push(resolve)) : reply(answer)),
  });
  const page = render(createElement(StoryboardStudio, { initialId: DOC_ID, initialStep: 2 }));
  return {
    page,
    user: userEvent.setup(),
    asked: () => api.calls.filter(({ method, path }) => method === 'POST' && path === ROUTE).map(({ body }) => body as ProposalRequest),
    estimates: () => api.calls.filter(({ method, path }) => method === 'GET' && path === ROUTE).map(({ url }) => url),
    writes: () => api.calls.filter(({ method }) => method === 'PUT' || method === 'PATCH'),
    answer: (value: object | string) => act(async () => waiting.shift()?.(reply(value))),
  };
}
type User = ReturnType<typeof userEvent.setup>;

const start = async (user: User) => user.click(await screen.findByRole('button', { name: 'Start from recordings' }));
/** The page, with the estimate there. */
async function open(options: Options = {}) {
  const shown = studio(options);
  await start(shown.user);
  await waitFor(() => expect(button('Propose scenes')?.disabled).toBe(false));
  return shown;
}
const propose = (user: User) => user.click(button('Propose scenes')!);
const part = () => screen.getByRole('region', { name: 'Propose scenes' });
const step = (user: User, name: RegExp) => user.click(within(screen.getByRole('navigation', { name: 'Steps' })).getByRole('button', { name }));
const sizes = () => draftSentences().map((sentences) => sentences.length);

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('before a proposal', () => {
  it('says what it costs, where the words go and what comes back', async () => {
    await open();
    expect(part().textContent).toBe(`Propose scenesAbout $0.01 to $0.05, not measured yet.The words go to OpenAI · GPT-6.2 Sol, no sound. ${WHAT}`);
  });

  it('says so for a model on this computer', async () => {
    await open({ estimate: { ...ESTIMATE, model: 'Ollama · qwen', isLocal: true, usd: { from: 0, to: 0 } } });
    expect(part().textContent).toBe(`Propose scenesRuns on this computer with Ollama · qwen. No cost.${WHAT}`);
  });

  it('has words for small, equal and unknown costs', () => {
    const cost = (usd: ProposalEstimate['usd']) => proposalCostWords({ ...ESTIMATE, usd });
    expect(cost(null)).toBe('The cost is not known.');
    expect(cost({ from: 0.001, to: 0.004 })).toBe('Under $0.01, not measured yet.');
    expect(cost({ from: 0.004, to: 0.02 })).toBe('Up to $0.02, not measured yet.');
    expect(cost({ from: 0.021, to: 0.022 })).toBe('About $0.02, not measured yet.');
    expect(unusableWords(null)).toBe('The answer could not be used, so nothing has changed. Try again.');
  });

  it('works when the cost could not be estimated', async () => {
    await open({ estimate: 'Broken.' });
    expect(part().textContent).toBe(`Propose scenesThe cost could not be estimated.The words go to the model chosen in Brief, under Advanced. No sound is sent. ${WHAT}`);
    expect(unnamedWhereWords('script')).toBe('The words go to the model chosen in Brief, under Advanced.');
  });

  it('is off without a key', async () => {
    const { user } = studio({ estimate: { ...ESTIMATE, problem: 'OpenAI has no key.' } });
    await start(user);
    expect((await screen.findByText('OpenAI has no key.')).className).toContain('text-amber-800');
    expect(button('Propose scenes')?.disabled).toBe(true);
    expect(within(part()).queryByText(/The words go/)).toBeNull();
  });

  it('is off without room, and asks for no estimate', async () => {
    const scenes = Array.from({ length: 40 }, (_, index): StoryboardScene => ({ id: `scene-${index}`, title: '', shows: '', speech: 'Words.' }));
    const { user, estimates } = studio({ scenes });
    await user.click(await screen.findByRole('button', { name: /^Voice/ }));
    await user.click(await screen.findByRole('button', { name: 'Make scenes from recordings' }));
    expect(await screen.findByText('A storyboard holds at most 40 scenes, and there are 40.')).toBeTruthy();
    expect(button('Propose scenes')?.disabled).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(estimates()).toEqual([]);
  });

  it('is not there for one sentence', async () => {
    const { user } = studio({ view: saidView({ r1: HEARD[0] }) });
    await start(user);
    await screen.findByRole('button', { name: 'Make 1 scene' });
    expect(button('Propose scenes')).toBeNull();
  });

  it('asks for the estimate once after quick changes, with numbers only', async () => {
    const { user, estimates } = await open();
    expect(estimates()).toEqual([`${ROUTE}?chars=${HEARD.join('').length}&sentences=4&provider=openai&model=gpt-6.2-sol`]);
    const tick = () => user.click(screen.getByRole('checkbox', { name: 'Use recording 2' }));
    await tick();
    await tick();
    await tick();
    // The answer of before stays meanwhile.
    expect(button('Propose scenes')?.disabled).toBe(false);
    await waitFor(() => expect(estimates()).toHaveLength(2));
    expect(estimates()[1]).toContain('sentences=2');
  });
});

describe('a proposal', () => {
  it('gives the draft titles and starts, and the author changes them; nothing is saved', async () => {
    const { user, asked, writes } = await open({ answer: ANSWER });
    await user.click(button(HEARD[3])!);
    await user.clear(screen.getByRole('textbox', { name: 'Correct the words' }));
    await user.keyboard('Purple storms touch clouds.{Enter}');
    await propose(user);

    expect(await screen.findByText('3 scenes proposed ($0.02, 14 s). Change what does not fit.')).toBeTruthy();
    expect(asked()).toEqual([
      {
        sentences: [
          { text: HEARD[0], pauseSeconds: expect.any(Number), startsRecording: true },
          { text: HEARD[1], pauseSeconds: expect.any(Number), startsRecording: false },
          { text: HEARD[2], pauseSeconds: expect.any(Number), startsRecording: true },
          { text: 'Purple storms touch clouds.', pauseSeconds: expect.any(Number), startsRecording: false },
        ],
        goal: expect.any(Object),
        maxScenes: 40,
        model: { provider: 'openai', model: 'gpt-6.2-sol' },
      },
    ]);
    expect([1, 2, 3].map((n) => draftTitle(n).value)).toEqual(['Fruit', 'The sea', 'Hills']);
    expect(document.activeElement).toBe(draftTitle(1));
    expect(button('Purple storms touch clouds.')).not.toBeNull();

    await user.click(button('Join with scene 2')!);
    await user.click(button(`Start a scene here: ${HEARD[1]}`)!);
    await user.keyboard('Taxis');
    expect([1, 2, 3].map((n) => draftTitle(n).value)).toEqual(['Fruit', 'Taxis', 'The sea']);
    expect(button('Make 3 scenes')?.disabled).toBe(false);
    expect(writes()).toEqual([]);
  });

  it('asks before it replaces what the author made, and Cancel sends nothing', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { user, asked } = await open({ answer: ANSWER });
    await propose(user);
    await screen.findByText(/^3 scenes proposed/);
    // Nothing was changed since.
    await propose(user);
    await waitFor(() => expect(asked()).toHaveLength(2));
    await screen.findByText(/^3 scenes proposed/);
    expect(confirm).not.toHaveBeenCalled();
    await user.type(draftTitle(2), ' again');
    await propose(user);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(REPLACE);
    expect(asked()).toHaveLength(2);
    expect(draftTitle(2).value).toBe('The sea again');
    confirm.mockReturnValue(true);
    await propose(user);
    await waitFor(() => expect(draftTitle(2).value).toBe('The sea'));
  });

  it.each([
    [{ ...ANSWER, scenes: null, answers: 2, costUsd: 0.03 }, 'The answer could not be used, so nothing has changed ($0.03). Try again.'],
    ['The model is not reached.', 'The model is not reached.'],
  ])('that did not come changes nothing and says why (%#)', async (answer, words) => {
    const { user } = await open({ answer });
    await propose(user);
    expect((await screen.findByRole('alert')).textContent).toBe(words);
    expect(sizes()).toEqual([2, 2]);
    expect(button('Propose scenes')?.disabled).toBe(false);
  });
});

describe('while it runs', () => {
  it('only playing works, and a second press does nothing', async () => {
    const { user, asked, answer } = await open();
    act(() => {
      button('Propose scenes')!.click();
      button('Propose scenes')?.click();
    });
    expect(within(part()).getByRole('status').textContent).toBe('Finding the scenes…');
    expect(button('Propose scenes')).toBeNull();
    expect(document.activeElement === document.body).toBe(false);
    const off = [draftTitle(1), button(HEARD[0])!, button(`Start a scene here: ${HEARD[1]}`)!, button('Join with scene 1')!, button('Make 2 scenes')!, button('Add files')!, screen.getByRole<HTMLInputElement>('checkbox', { name: 'Use recording 1' })];
    expect(off.map(({ disabled }) => disabled)).toEqual(off.map(() => true));
    expect([button('Play scene 1')!, button(`Play: ${HEARD[0]}`)!].map(({ disabled }) => disabled)).toEqual([false, false]);
    await answer(ANSWER);
    expect(sizes()).toEqual([2, 1, 1]);
    expect(draftTitle(1).disabled).toBe(false);
    expect(asked()).toHaveLength(1);
  });

  it('goes on through another step, and the answer is put in', async () => {
    const { user, answer } = await open();
    await propose(user);
    await step(user, /Brief/);
    await step(user, /Script/);
    await start(user);
    expect(await screen.findByText('Finding the scenes…')).toBeTruthy();
    await step(user, /Brief/);
    await answer(ANSWER);
    await step(user, /Script/);
    await start(user);
    expect(await screen.findByText(/^3 scenes proposed/)).toBeTruthy();
    expect(draftTitle(2).value).toBe('The sea');
  });

  it('throws the answer away when another variant is opened, and the draft of both stays', async () => {
    const tall: EditionSummary = { ...ORIGINAL, id: 'e2', name: 'Tall', versions: 0, keyFramesId: null, keyFramesShape: null };
    const { user, asked, answer } = await open({ editions: [ORIGINAL, tall] });
    await user.type(draftTitle(1), 'Mine');
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await propose(user);
    const kept = JSON.stringify(window.localStorage);
    expect(kept).toContain('Mine');
    const openVariant = async (from: RegExp, to: RegExp) => {
      await user.click(await screen.findByRole('button', { name: from }));
      await user.click(within(screen.getByRole('list', { name: 'Variants' })).getByRole('button', { name: to }));
      await screen.findByRole('button', { name: new RegExp(`^Variant: *${to.source.slice(1)}`) });
      await start(user);
      await screen.findByRole('textbox', { name: 'Title of scene 1' });
    };
    const isUnchanged = () => {
      expect(sizes()).toEqual([2, 2]);
      expect([1, 2].map((n) => draftTitle(n).value)).toEqual(['Mine', '']);
      expect(draftTitle(1).disabled).toBe(false);
      expect(screen.queryByText(/scenes proposed|Finding the scenes/)).toBeNull();
    };
    await openVariant(/^Variant: *Original/, /^Tall/);
    await answer(ANSWER);
    isUnchanged();
    await openVariant(/^Variant: *Tall/, /^Original/);
    isUnchanged();
    expect(JSON.stringify(window.localStorage)).toBe(kept);
    expect(asked()).toHaveLength(1);
  });

  it('throws the answer away when the workspace is gone', async () => {
    const { user, answer, page } = await open();
    const error = vi.spyOn(console, 'error');
    await propose(user);
    page.unmount();
    await answer(ANSWER);
    expect(error).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
  });
});
