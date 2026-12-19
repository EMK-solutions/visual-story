import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORYBOARD_SETTINGS, type StoryboardEdit } from '@/lib/storyboard-doc';
import { createStoryboard, fetchPresetTexts, readStoryboard, saveStoryboard } from '../studio-api';
import { DOC_ID, fakeApi, jsonResponse, storedDoc } from './fake-api';

const edit: StoryboardEdit = { name: 'Q3 review', settings: DEFAULT_STORYBOARD_SETTINGS, scenes: [], notes: [] };
const PUT = `PUT /api/storyboards/${DOC_ID}`;

afterEach(() => vi.unstubAllGlobals());

describe('fetchPresetTexts', () => {
  it('turns CRLF line ends of the preset texts into LF', async () => {
    const preset = (id: string) => ({ id, title: 'T', description: 'D', text: 'One\r\nTwo' });
    fakeApi({ 'GET /api/storyboard-presets': () => jsonResponse({ styles: [preset('business')], paces: [preset('by-content')] }) });
    const texts = await fetchPresetTexts();
    expect(texts.styles[0]?.text).toBe('One\nTwo');
    expect(texts.paces[0]?.text).toBe('One\nTwo');
  });
});

describe('saveStoryboard', () => {
  it('returns the parsed doc on 200 and sends PUT with the edit as JSON', async () => {
    const api = fakeApi({ [PUT]: () => jsonResponse({ doc: storedDoc() }) });
    const result = await saveStoryboard(DOC_ID, edit);
    expect(result).toEqual({ kind: 'ok', doc: storedDoc() });
    const init = api.calls[0]?.init;
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify(edit));
  });

  it('is refused with the route text on 400', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'The storyboard is not valid.' }, 400) });
    expect(await saveStoryboard(DOC_ID, edit)).toEqual({ kind: 'refused', message: 'The storyboard is not valid.' });
  });

  it('is missing on 404', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'No such storyboard.' }, 404) });
    expect(await saveStoryboard(DOC_ID, edit)).toEqual({ kind: 'missing' });
  });

  it('fails on 500 with the route text', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ error: 'The storyboard could not be saved.' }, 500) });
    expect(await saveStoryboard(DOC_ID, edit)).toEqual({ kind: 'failed', message: 'The storyboard could not be saved.' });
  });

  it('fails without a connection', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await saveStoryboard(DOC_ID, edit)).toEqual({ kind: 'failed', message: 'No connection to the app. Your changes are kept here.' });
  });

  it('fails when the answer is not a storyboard', async () => {
    fakeApi({ [PUT]: () => jsonResponse({ doc: { id: 'x' } }) });
    expect(await saveStoryboard(DOC_ID, edit)).toEqual({ kind: 'failed', message: 'The saved storyboard could not be read back.' });
  });

  it('asks for keepalive only when asked and the body is short', async () => {
    const api = fakeApi({ [PUT]: () => jsonResponse({ doc: storedDoc() }) });
    await saveStoryboard(DOC_ID, edit);
    await saveStoryboard(DOC_ID, edit, { keepalive: true });
    const long = { ...edit, scenes: [{ id: 'scene-1', title: '', shows: '', speech: 'x'.repeat(70_000) }] };
    await saveStoryboard(DOC_ID, long, { keepalive: true });
    expect(api.calls.map((call) => call.init?.keepalive === true)).toEqual([false, true, false]);
  });
});

describe('readStoryboard', () => {
  it('is null on 404', async () => {
    fakeApi({});
    expect(await readStoryboard(DOC_ID)).toBeNull();
  });

  it('throws when the doc does not pass the schema', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}`]: () => jsonResponse({ doc: { id: 'x' } }) });
    await expect(readStoryboard(DOC_ID)).rejects.toThrow('The storyboard could not be read.');
  });

  it('returns the doc', async () => {
    fakeApi({ [`GET /api/storyboards/${DOC_ID}`]: () => jsonResponse({ doc: storedDoc() }) });
    expect(await readStoryboard(DOC_ID)).toEqual(storedDoc());
  });
});

describe('createStoryboard', () => {
  it('posts an empty body for a blank name, the name otherwise', async () => {
    const api = fakeApi({ 'POST /api/storyboards': () => jsonResponse({ doc: storedDoc() }, 201) });
    await createStoryboard('  ');
    await createStoryboard('Q3');
    expect(api.calls.map((call) => call.body)).toEqual([{}, { name: 'Q3' }]);
  });
});
