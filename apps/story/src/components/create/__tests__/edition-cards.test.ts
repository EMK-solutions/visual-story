// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookOf } from '@/lib/story-look';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardSave } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { DOC_ID, ORIGINAL, fakeApi, jsonResponse } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, parcelDoc } from './parcel-versions';

/** The variants on the Brief, with a fake server that keeps the shared look as the real one does (ADR-017). */

configure({ asyncUtilTimeout: 5_000 });

const PATH = `/api/storyboards/${DOC_ID}`;
const SHARED = ORIGINAL.look;
const LORA = { ...SHARED, font: 'lora' as const };
const TALL: EditionSummary = { ...ORIGINAL, id: 'e2', name: 'Tall', shape: '9:16', versions: 0, keyFramesId: null, keyFramesShape: null };
const BOLD: EditionSummary = { ...TALL, id: 'e3', name: 'Bold', shape: '16:9', hasOwnLook: true, look: LORA };

function server(...start: EditionSummary[]) {
  let editions = start;
  let shared = SHARED;
  const base = parcelDoc();
  const docOf = (id: string): StoryboardDoc => {
    const edition = editions.find((one) => one.id === id) ?? ORIGINAL;
    const isMade = edition.keyFramesId !== null;
    return { ...base, settings: { ...base.settings, ...edition.look, format: { ...base.settings.format, shape: edition.shape } }, versions: isMade ? [PARCEL_V1] : [], currentVersionId: isMade ? 'v1' : null };
  };
  const setLook = (id: string, look: typeof shared, hasOwnLook: boolean): void => {
    if (!hasOwnLook) shared = look;
    editions = editions.map((one) => (one.id === id ? { ...one, look, hasOwnLook } : one.hasOwnLook ? one : { ...one, look: shared }));
  };
  const answer = (id: string) => jsonResponse({ doc: docOf(id), editionId: id, editions });
  const editionIn = (url: string) => new URL(url, 'http://localhost').searchParams.get('edition') ?? 'e1';
  const patch = (id: string) => (init?: RequestInit) => {
    const { hasOwnLook } = JSON.parse(String(init?.body)) as { hasOwnLook: boolean };
    setLook(id, hasOwnLook ? docLook(id) : shared, hasOwnLook);
    return answer(id);
  };
  const docLook = (id: string) => lookOf(docOf(id).settings);
  const api = fakeApi({
    [`GET ${PATH}`]: (_init, url) => answer(editionIn(url)),
    [`PUT ${PATH}`]: (init, url) => {
      const id = editionIn(url);
      const edit = JSON.parse(String(init?.body)) as StoryboardSave;
      const isOwn = editions.find((one) => one.id === id)?.hasOwnLook ?? false;
      if (edit.hasOwnLook === isOwn) setLook(id, lookOf(edit.settings), isOwn);
      return jsonResponse({ doc: { ...docOf(id), name: edit.name, scenes: edit.scenes } });
    },
    [`GET ${PATH}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
    [`GET ${PATH}/editions`]: () => jsonResponse({ editions: editions.map((one) => ({ ...one, outdated: one.keyFramesId === null ? null : 0, isLookNew: one.keyFramesId === null ? null : one.look.font !== SHARED.font })) }),
    [`GET ${PATH}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    'GET /api/storyboard-examples': () => jsonResponse({ examples: [] }),
    ...Object.fromEntries(start.map(({ id }) => [`PATCH ${PATH}/editions/${id}`, patch(id)])),
  });
  return { sent: (method: string) => api.calls.filter((call) => call.method === method), look: (id: string) => editions.find((one) => one.id === id)?.look.font };
}

const show = (editionId = 'e1', step: StudioStep = 1) => {
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialEditionId: editionId, initialStep: step }));
  return userEvent.setup();
};
const list = () => screen.findByRole('list', { name: 'Variants to open' });
const cards = async () => within(await list()).getAllByRole('button');
const pickFont = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  await user.click(await screen.findByRole('button', { name: 'Change font' }));
  await user.click(screen.getByRole('radio', { name }));
};
const heading = (name: RegExp) => screen.findByRole('heading', { name });

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('the variants on the Brief', () => {
  it('are not shown for a story with one', async () => {
    server(ORIGINAL);
    show();
    await heading(/^Look$/);
    expect(screen.queryByRole('list', { name: 'Variants to open' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use an own look' })).toBeNull();
  });

  it('say shape and standing, and a look only when it is an own one', async () => {
    server(ORIGINAL, TALL, BOLD);
    show();
    await waitFor(async () => expect((await cards()).map(({ textContent }) => textContent)).toEqual(['OriginalWide 16:9 · up to date', 'TallTall 9:16 · no key frames yet', 'BoldWide 16:9 · no key frames yetOwn look: Lora']));
    expect((await cards()).map((card) => card.getAttribute('aria-current'))).toEqual(['true', null, null]);
    expect(screen.getByText('Used by 2 of 3 variants')).toBeTruthy();
  });

  it('open with one click, on the Brief, with their own look', async () => {
    server(ORIGINAL, TALL, BOLD);
    const user = show();
    await user.click((await cards())[2] as HTMLElement);
    expect(await heading(/^Font: Lora/)).toBeTruthy();
    expect(window.location.search).toBe(`?id=${DOC_ID}&edition=e3&step=1`);
    expect(screen.getByText('Only this variant')).toBeTruthy();
  });

  it('share a change of the look, and say which key frames do not have it yet', async () => {
    const { sent, look } = server(ORIGINAL, TALL, BOLD);
    const user = show();
    await pickFont(user, /Lora/);
    await waitFor(async () => expect((await cards())[0]?.textContent).toContain('new look not applied'));
    expect(sent('PUT').every(({ body }) => (body as StoryboardSave).hasOwnLook === false)).toBe(true);
    expect([look('e1'), look('e2')]).toEqual(['lora', 'lora']);
    await user.click((await cards())[1] as HTMLElement);
    expect(await heading(/^Format: 9:16/)).toBeTruthy();
    expect(await heading(/^Font: Lora/)).toBeTruthy();
  });

  it('take an own look, which leaves the shared one alone', async () => {
    const { look } = server(ORIGINAL, TALL);
    const user = show();
    expect(await screen.findByText('Same in all variants')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Use an own look' }));
    expect(await screen.findByText('Only this variant')).toBeTruthy();
    await pickFont(user, /Lora/);
    await waitFor(() => expect(look('e1')).toBe('lora'));
    expect(look('e2')).toBe(SHARED.font);
  });

  it('go back to the shared look after a question, and no later save undoes it', async () => {
    const { look, sent } = server(ORIGINAL, TALL, BOLD);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const user = show('e3');
    const back = await screen.findByRole('button', { name: 'Use the shared look' });
    await user.click(back);
    expect(sent('PATCH')).toHaveLength(0);
    await user.click(back);
    expect(confirm).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.queryByRole('heading', { name: /^Font: Lora/ })).toBeNull());
    expect(screen.getByText('Same in all variants')).toBeTruthy();
    await user.type(screen.getByRole('textbox', { name: 'Storyboard name' }), '!');
    await waitFor(() => expect(sent('PUT')).toHaveLength(1));
    expect((sent('PUT')[0]?.body as StoryboardSave).settings.font).toBe(SHARED.font);
    expect([look('e1'), look('e2'), look('e3')]).toEqual([SHARED.font, SHARED.font, SHARED.font]);
  });

  it('keep the scene the author is at', async () => {
    server(ORIGINAL, TALL);
    const user = show('e1', 2);
    await user.click(await screen.findByRole('button', { name: /^2 On the road/ }));
    await user.click(screen.getByRole('button', { name: /^1 Brief/ }));
    await user.click((await cards())[1] as HTMLElement);
    await heading(/^Format: 9:16/);
    await user.click(screen.getByRole('button', { name: /^2 Script/ }));
    expect(await screen.findByRole('region', { name: 'Scene 2' })).toBeTruthy();
  });

  it('get another one from the form under them', async () => {
    server(ORIGINAL, TALL);
    const user = show();
    await user.click(await screen.findByRole('button', { name: 'New variant' }));
    const own = () => screen.getByRole<HTMLInputElement>('radio', { name: /^An own look/ }).checked;
    expect(own()).toBe(true);
    await user.click(screen.getByRole('radio', { name: 'Tall 9:16' }));
    expect(own()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'New variant' })).toBeNull();
  });
});
