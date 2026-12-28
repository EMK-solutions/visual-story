// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc, StoryboardVersion } from '@/lib/storyboard-doc';
import { StoryboardStudio } from '../StoryboardStudio';
import type { StudioStep } from '../studio-steps';
import { create, ESTIMATE, estimateRoute, POST, waitForCreate } from './create-host';
import { DOC_ID, ORIGINAL, fakeApi, jsonResponse, savedIn, type FakeRoute } from './fake-api';
import { PARCEL_ANSWER, PARCEL_PROJECT, PARCEL_V1, SCENES_ANSWER, SCENES_PROJECT, parcelDoc, scenesVersion } from './parcel-versions';

/** Whether the page has a take, as if one had been recorded. */
const recorded = vi.hoisted(() => ({ hasTake: false }));
vi.mock('../use-recordings', async (original) => {
  const real = await original<typeof import('../use-recordings')>();
  return {
    ...real,
    useRecordings: (options: Parameters<typeof real.useRecordings>[0]) => {
      const recordings = real.useRecordings(options);
      return recorded.hasTake ? { ...recordings, hasUnsaved: true } : recordings;
    },
  };
});

/** The variants of a story in the studio (SV P3, P4), with a fake server that keeps them. */

configure({ asyncUtilTimeout: 2_500 });

const PATH = `/api/storyboards/${DOC_ID}`;
const TALL: EditionSummary = { id: 'e2', name: 'Tall', isArchived: false, shape: '9:16', look: ORIGINAL.look, hasOwnLook: false, versions: 0, keyFramesId: null, keyFramesShape: null };
const BOLD: EditionSummary = { ...TALL, name: 'Bold', shape: '16:9', versions: 1, keyFramesId: 'v2', keyFramesShape: '16:9' };
const { input, scenes, answerFile, projectFile } = scenesVersion();
/** Made for the second variant on its own, with a scene that v1 does not have. */
const V2: StoryboardVersion = { ...PARCEL_V1, id: 'v2', input, scenes, answerFile, projectFile };

function server(second: EditionSummary | null, outdated: Record<string, number | null> = {}, routes: Record<string, FakeRoute> = {}) {
  const base = parcelDoc();
  const secondDoc = (edition: EditionSummary): StoryboardDoc => {
    const versions = edition.keyFramesId === null ? [] : [V2];
    return parcelDoc({ settings: { ...base.settings, format: { ...base.settings.format, shape: edition.shape } }, versions, currentVersionId: edition.keyFramesId });
  };
  let editions: EditionSummary[] = second === null ? [ORIGINAL] : [ORIGINAL, second];
  let docs: Record<string, StoryboardDoc> = { e1: base, ...(second === null ? {} : { e2: secondDoc(second) }) };
  const answer = (editionId: string) => jsonResponse({ doc: docs[editionId], editionId, editions });
  const editionIn = (url: string) => new URL(url, 'http://localhost').searchParams.get('edition') ?? 'e1';
  const api = fakeApi({
    [`GET ${PATH}`]: (_init, url) => answer(editionIn(url)),
    [`PUT ${PATH}`]: (init, url) => {
      const id = editionIn(url);
      const saved = savedIn(docs[id] ?? base, init);
      // The words are those of all variants.
      docs = { ...Object.fromEntries(Object.entries(docs).map(([other, doc]) => [other, { ...doc, name: saved.name, scenes: saved.scenes }])), [id]: saved };
      return jsonResponse({ doc: docs[id] });
    },
    [`GET ${PATH}/estimate`]: () => jsonResponse({ problem: null, segments: 0, estimates: null }),
    [`GET ${PATH}/editions`]: () => jsonResponse({ editions: editions.map((edition) => ({ ...edition, outdated: outdated[edition.id] ?? null, isLookNew: null })) }),
    [`POST ${PATH}/editions`]: (init) => {
      const { name, shape } = JSON.parse(String(init?.body)) as EditionSummary;
      const made = { ...TALL, name, shape };
      editions = [...editions, made];
      docs = { ...docs, e2: secondDoc(made) };
      return answer('e2');
    },
    ...Object.fromEntries(
      ['e1', 'e2'].map((id) => [
        `PATCH ${PATH}/editions/${id}`,
        (init?: RequestInit) => {
          editions = editions.map((edition) => (edition.id === id ? { ...edition, ...(JSON.parse(String(init?.body)) as Partial<EditionSummary>) } : edition));
          return answer(id);
        },
      ]),
    ),
    [`GET ${PATH}/versions/v1`]: () => jsonResponse({ version: PARCEL_V1, answer: PARCEL_ANSWER, project: PARCEL_PROJECT }),
    [`GET ${PATH}/versions/v2`]: () => jsonResponse({ version: V2, answer: SCENES_ANSWER, project: SCENES_PROJECT }),
    ...routes,
  });
  return { api, sent: (method: string) => api.calls.filter((call) => call.method === method) };
}

const show = (step: StudioStep = 1, editionId: string | null = null) => {
  render(createElement(StoryboardStudio, { initialId: DOC_ID, initialEditionId: editionId, initialStep: step }));
  return userEvent.setup();
};
const menu = (name: string | RegExp) => screen.findByRole('button', { name });
const list = () => screen.getByRole('list', { name: 'Variants' });

beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }));
afterEach(() => {
  recorded.hasTake = false;
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('a story with one variant', () => {
  it('offers another one only, and says nothing of variants elsewhere', async () => {
    server(null);
    const user = show();
    await user.click(await menu('New variant'));
    expect(screen.getByRole('form', { name: 'New variant' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Variants' })).toBeNull();
    expect(screen.queryByText('This variant')).toBeNull();
    expect(screen.queryByText('All variants')).toBeNull();
  });

  it('makes the same content for the other screen, without key frames, and opens it at the brief', async () => {
    const { sent } = server(null);
    const user = show(2);
    await user.click(await menu('New variant'));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: /^The same content in Tall 9:16/ }).checked).toBe(true);
    // The other shape goes without saying.
    expect(screen.queryByRole('group', { name: 'Shape' })).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Name').value).toBe('Tall');
    await user.click(screen.getByRole('button', { name: 'Make the variant' }));
    await menu(/^Variant: *Tall/);
    expect(sent('POST').map(({ body }) => body)).toEqual([{ name: 'Tall', from: 'e1', shape: '9:16', start: 'adapt', look: 'shared' }]);
    expect(window.location.search).toBe(`?id=${DOC_ID}&edition=e2&step=1`);
    expect(screen.getAllByText('This variant').length).toBeGreaterThan(0);
    expect(screen.getAllByText('All variants').length).toBeGreaterThan(0);
  });

  it('makes new visuals from the script alone, with a look of their own and in either shape', async () => {
    const { sent } = server(null);
    const user = show();
    await user.click(await menu('New variant'));
    await user.click(screen.getByRole('radio', { name: /^New visuals/ }));
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Wide 16:9' }).checked).toBe(true);
    expect(screen.getByText(/nothing of the pictures of "Original" is used/)).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Tall 9:16' }));
    await user.click(screen.getByRole('button', { name: 'Make the variant' }));
    await waitFor(() => expect(sent('POST').map(({ body }) => body)).toEqual([{ name: 'New visuals', from: 'e1', shape: '9:16', start: 'empty', look: 'own' }]));
  });
});

describe('a variant that adapts another one', () => {
  const SOURCE = '"Original" (v1), laid out for 9:16';

  it('says so on its card and under Create', async () => {
    server({ ...TALL, adaptedFrom: 'e1' });
    const user = show(1, 'e2');
    expect(await screen.findByText('Same content as Original')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^3 Create/ }));
    expect(await screen.findByText(`Key frames of ${SOURCE}`)).toBeTruthy();
  });

  it('is said of no other', async () => {
    server(TALL);
    show(3, 'e2');
    await waitForCreate();
    expect(screen.queryByText(/laid out for/)).toBeNull();
  });
});

describe('with a recording that is not saved', () => {
  it('asks once before another variant is made, and makes none after a no', async () => {
    const { sent } = server(null);
    recorded.hasTake = true;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = show();
    await user.click(await menu('New variant'));
    const make = () => user.click(screen.getByRole('button', { name: 'Make the variant' }));
    await make();
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(sent('POST')).toEqual([]);
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Make the variant' }).disabled).toBe(false));
    await make();
    await menu(/^Variant: *Tall/);
    expect([confirm.mock.calls.length, sent('POST').length]).toEqual([2, 1]);
  });

  it('asks once before a variant is archived, and changes nothing after a no', async () => {
    const { sent } = server(TALL);
    recorded.hasTake = true;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = show(1, 'e2');
    await user.click(await menu(/^Variant: *Tall/));
    const archive = () => user.click(screen.getByRole('button', { name: 'Archive' }));
    await archive();
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(sent('PATCH')).toEqual([]);
    await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Archive' }).disabled).toBe(false));
    await archive();
    await menu(/^Variant: *Original/);
    expect([confirm.mock.calls.length, sent('PATCH').length]).toEqual([2, 1]);
  });
});

describe('while a variant is being made', () => {
  const NEW = { ...TALL, name: 'New look', shape: '16:9' as const };
  const slow = () => {
    let finish = (): void => {};
    const made = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const route: FakeRoute = async () => {
      await made;
      return jsonResponse({ doc: parcelDoc({ versions: [], currentVersionId: null }), editionId: 'e2', editions: [ORIGINAL, NEW] });
    };
    return { finish: () => finish(), route };
  };

  it('saves what was typed meanwhile before it opens the new one', async () => {
    const { finish, route } = slow();
    const { api } = server(NEW, {}, { [`POST ${PATH}/editions`]: route });
    const user = show(2);
    await user.click(await menu(/^Variant: *Original/));
    await user.click(screen.getByRole('button', { name: 'New variant…' }));
    await user.click(screen.getByRole('button', { name: 'Make the variant' }));
    await user.type(screen.getByRole('textbox', { name: /What is said/ }), ' Today.');
    finish();
    await menu(/^Variant: *New look/);
    const order = api.calls.map(({ method, url }) => `${method} ${url}`);
    expect(order.indexOf(`PUT ${PATH}?edition=e1`)).toBeGreaterThan(-1);
    expect(order.indexOf(`PUT ${PATH}?edition=e1`)).toBeLessThan(order.indexOf(`GET ${PATH}?edition=e2`));
  });

  it('stays with a run that was started meanwhile, and says so', async () => {
    const { finish, route } = slow();
    const never = new Promise<Response>(() => {});
    const { api } = server({ ...NEW, name: 'Other' }, {}, { [`POST ${PATH}/editions`]: route, [POST]: () => never, [ESTIMATE]: estimateRoute() });
    const user = show(3, 'e2');
    await waitForCreate();
    await user.click(await menu(/^Variant: *Other/));
    await user.click(screen.getByRole('button', { name: 'New variant…' }));
    await user.click(screen.getByRole('button', { name: 'Make the variant' }));
    await create(user);
    const before = api.calls.filter(({ method, path }) => method === 'GET' && path === PATH).length;
    finish();
    await user.click(await menu(/^Variant:/));
    expect((await screen.findAllByText(/^A run is under way/)).length).toBeGreaterThan(0);
    expect(api.calls.filter(({ method, path }) => method === 'GET' && path === PATH)).toHaveLength(before);
  });
});

describe('a story with several variants', () => {
  it('says how each stands, and opens another one at the same step', async () => {
    const { api } = server(TALL, { e1: 2 });
    const user = show(2);
    await user.click(await menu(/^Variant: *Original/));
    const items = within(list()).getAllByRole('button');
    await waitFor(() => expect(items[0]?.textContent).toContain('2 scenes out of date'));
    expect(items[1]?.textContent).toContain('no key frames yet');
    await user.click(items[1] as HTMLElement);
    await menu(/^Variant: *Tall/);
    expect(window.location.search).toBe(`?id=${DOC_ID}&edition=e2&step=2`);
    expect(api.calls.some(({ url }) => url === `${PATH}?edition=e2`)).toBe(true);
  });

  it('saves an edit into the variant it was made in before it opens the other', async () => {
    const { api, sent } = server(TALL);
    const user = show();
    await user.type(await screen.findByRole('textbox', { name: /name/i }), '!');
    await user.click(await menu(/^Variant: *Original/));
    await user.click(within(list()).getByRole('button', { name: /^Tall/ }));
    await menu(/^Variant: *Tall/);
    expect(sent('PUT').map(({ url }) => url)).toEqual([`${PATH}?edition=e1`]);
    const order = api.calls.map(({ method, url }) => `${method} ${url}`);
    expect(order.indexOf(`PUT ${PATH}?edition=e1`)).toBeLessThan(order.indexOf(`GET ${PATH}?edition=e2`));
  });

  it('stays where it is while an edit cannot be saved', async () => {
    const { api } = server(TALL);
    const user = show();
    const name = await screen.findByRole('textbox', { name: /name/i });
    await user.clear(name);
    await user.click(await menu(/^Variant: *Original/));
    await user.click(within(list()).getByRole('button', { name: /^Tall/ }));
    expect((await screen.findAllByRole('alert')).some(({ textContent }) => textContent?.includes('this variant stays open'))).toBe(true);
    expect(api.calls.some(({ url }) => url === `${PATH}?edition=e2`)).toBe(false);
  });

  it('keeps the open variant during a run, and says why', async () => {
    const never = new Promise<Response>(() => {});
    server(TALL, {}, { [POST]: () => never, [ESTIMATE]: estimateRoute() });
    const user = show(3, 'e2');
    await create(user);
    await user.click(await menu(/^Variant: *Tall/));
    expect(await screen.findByText(/^A run is under way/)).toBeTruthy();
    expect(within(list()).getByRole<HTMLButtonElement>('button', { name: /^Original/ }).disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'New variant…' }).disabled).toBe(true);
  });

  it('renames, archives and brings back', async () => {
    const { sent } = server(TALL);
    const user = show(1, 'e2');
    await user.click(await menu(/^Variant: *Tall/));
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const field = screen.getByRole('textbox', { name: 'Name of the variant' });
    await user.clear(field);
    await user.type(field, 'Phone{Enter}');
    await menu(/^Variant: *Phone/);
    await user.click(screen.getByRole('button', { name: 'Archive' }));
    await user.click(await menu(/^Variant: *Original/));
    expect(within(list()).getAllByRole('button')).toHaveLength(1);
    await user.click(screen.getByText('Archived (1)'));
    await user.click(screen.getByRole('button', { name: 'Bring back Phone' }));
    await waitFor(() => expect(within(list()).getAllByRole('button')).toHaveLength(2));
    expect(sent('PATCH').map(({ url, body }) => [url.split('/').at(-1), body])).toEqual([['e2', { name: 'Phone' }], ['e2', { isArchived: true }], ['e2', { isArchived: false }]]);
  });

  it('shows a word changed in one as a changed scene in the other, ticked alone', async () => {
    server({ ...BOLD });
    const user = show(2);
    await user.type(await screen.findByRole('textbox', { name: /What is said/ }), ' Today.');
    await user.click(await menu(/^Variant: *Original/));
    await user.click(within(list()).getByRole('button', { name: /^Bold/ }));
    await menu(/^Variant: *Bold/);
    await user.click(screen.getByRole('button', { name: /Create$/ }));
    expect(await screen.findByText('Script changed')).toBeTruthy();
    const ticks = screen.getAllByRole<HTMLInputElement>('checkbox').map(({ checked }) => checked);
    expect(ticks).toEqual([true, false]);
  });

  it('gives the focus to the menu after a switch, and leads to Create when there is nothing to review', async () => {
    server(TALL);
    const user = show(4);
    await user.click(await menu(/^Variant: *Original/));
    await user.click(within(list()).getByRole('button', { name: /^Tall/ }));
    const button = await menu(/^Variant: *Tall/);
    await waitFor(() => expect(document.activeElement).toBe(button));
    expect(window.location.search).toBe(`?id=${DOC_ID}&edition=e2&step=3`);
  });

  it('says so when the variant of an address is not there', async () => {
    fakeApi({ [`GET ${PATH}`]: () => jsonResponse({ error: 'No such variant.' }, 404) });
    show(1, 'e9');
    expect(await screen.findByText('No such storyboard or variant.')).toBeTruthy();
  });

  it('compares the key frames of two variants scene by scene, with a scene only one has', async () => {
    server(BOLD);
    const user = show(4, 'e2');
    await user.click(await screen.findByRole('button', { name: 'Compare' }));
    const scenes = await screen.findByRole('list', { name: 'Compared scenes' });
    expect(within(screen.getByRole('group', { name: 'Other variants' })).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Original · v1']);
    expect(within(scenes).getAllByRole('heading').map(({ textContent }) => textContent)).toEqual(['Scene 1 · In the warehouse', 'Scene 2 · At the sorting hall', 'Scene 3 · On the road']);
    expect(within(scenes).getAllByText('Not in "Original"')).toHaveLength(1);
    expect(within(scenes).getAllByRole('list', { name: 'Original' })).toHaveLength(2);
    expect(within(scenes).getAllByRole('list', { name: 'Bold' })).toHaveLength(3);
  });
});
