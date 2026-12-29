import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEY_FRAMES_FIXTURES } from '@visual-flow/story-core';
import * as store from '@/lib/server/storyboards';
import { ownRoundStore } from '../own-rounds';
import { connectMcp, useTempStudio, type McpAnswer, type McpTestClient } from './mcp-client';
import { addHallScene, HALL_SCENE, keepParcel, makeParcelStory } from './parcel-story';

const mocks = vi.hoisted(() => ({ createChat: vi.fn() }));
vi.mock('@/lib/server/models', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/server/models')>()), createChat: mocks.createChat }));

const ANSWER_CHARS = 31_000;
const KEYS = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'];
const CHANGED = 'The storyboard has changed since you read the request. Call get_own_model_request again from part 1, with the same fields, and write a new answer.';

useTempStudio();

let mcp: McpTestClient;
let id = '';
beforeEach(async () => {
  KEYS.forEach((key) => vi.stubEnv(key, ''));
  mocks.createChat.mockReset();
  mcp = await connectMcp();
  id = (await makeParcelStory()).id;
});
afterEach(async () => {
  await mcp.close();
  expect(mocks.createChat).not.toHaveBeenCalled();
});

type Fields = Record<string, unknown>;
const ask = (more: Fields = {}): Promise<McpAnswer> => mcp.call('get_own_model_request', { storyboardId: id, mode: 'key-frames', ...more });

const PART = /^Part (\d+) of (\d+) of the request\. .*\n\n----- part \1 of \2 -----\n([\s\S]*)\n----- end of part \1 of \2 -----\n(.*)$/;
function partOf({ isError, text }: McpAnswer) {
  const [, number, total, content, next] = PART.exec(text) ?? [];
  if (isError || content === undefined) throw new Error(`not a part: ${text.slice(0, 200)}`);
  return { number: Number(number), total: Number(total), content, next };
}

/** The whole request, read part by part. */
async function wholeRequest(more: Fields = {}): Promise<string> {
  const first = partOf(await ask(more));
  let text = first.content;
  for (let part = 2; part <= first.total; part += 1) text += partOf(await ask({ ...more, part })).content;
  return text;
}
const changeSpeech = () => store.editStoryboard(id, ({ scenes }) => ({ scenes: scenes.map((scene, index) => (index === 0 ? { ...scene, speech: `${scene.speech} Today.` } : scene)) }));

describe('the request of the whole script', () => {
  it('holds the guide, the script and how to answer, in parts', async () => {
    const answer = await ask();
    const { number, total, next } = partOf(answer);
    expect(answer.data).toEqual({});
    expect([number, total > 1]).toEqual([1, true]);
    expect(next).toBe('Next: call get_own_model_request again with part 2 and the same fields.');
    for (let part = 1; part <= total; part += 1) expect((await ask({ part })).text.length).toBeLessThan(ANSWER_CHARS);
    expect(partOf(await ask({ part: total })).next).toBe('This was the last part. Now write the answer.');

    const text = await wholeRequest();
    expect(text.startsWith('===== GUIDE =====')).toBe(true);
    for (const segment of KEY_FRAMES_FIXTURES.parcel.segments) expect(text).toContain(segment.text);
    expect(text.endsWith('You have at most 3 answers.')).toBe(true);
  });

  it('is another one for an animated draft', async () => {
    expect(await wholeRequest({ mode: 'animated' })).not.toBe(await wholeRequest());
  });

  it('has no part past its end', async () => {
    const { total } = partOf(await ask());
    expect(await ask({ part: total + 1 })).toMatchObject({ isError: true, text: `The request has ${total} parts.` });
    expect((await ask({ part: 0 })).isError).toBe(true);
  });

  it('is made for the named variant', async () => {
    await store.createEdition(id, { name: 'Tall', from: 'e1', shape: '9:16', start: 'empty', look: 'shared' });
    expect((await ask()).text).toContain('Give editionId: e1');
    const [wide, tall] = [await wholeRequest({ editionId: 'e1' }), await wholeRequest({ editionId: 'e2' })];
    expect(tall).toContain('9:16');
    expect(tall).not.toBe(wide);
  });
});

describe('a later part', () => {
  it('is refused when the script changed, and part 1 starts again', async () => {
    await ask();
    await changeSpeech();
    // The same call again is refused too, however often.
    for (let time = 1; time <= 3; time += 1) expect(await ask({ part: 2 })).toMatchObject({ isError: true, text: CHANGED });
    expect(partOf(await ask()).number).toBe(1);
    expect(partOf(await ask({ part: 2 })).number).toBe(2);
  });

  it('is given when another server renewed the same request at the same time', async () => {
    await ask();
    vi.spyOn(ownRoundStore(), 'write').mockResolvedValueOnce(false);
    expect(partOf(await ask({ part: 2 })).number).toBe(2);
  });

  it('is refused in words when another server began another request, and so is part 1', async () => {
    await ask();
    const rounds = ownRoundStore();
    const { write } = rounds;
    vi.spyOn(rounds, 'write')
      .mockImplementationOnce(async (key, mine, held) => {
        if (mine.state === 'open') await write(key, { ...mine, requestHash: 'another' }, held);
        return false;
      })
      .mockResolvedValueOnce(false);
    const sentence = 'Another call with the same fields was just being handled. Send it again.';
    expect(await ask({ part: 2 })).toMatchObject({ isError: true, text: sentence });
    expect(await ask()).toMatchObject({ isError: true, text: sentence });
    expect(partOf(await ask()).number).toBe(1);
    expect(partOf(await ask({ part: 2 })).number).toBe(2);
  });

  it('works when nothing is known of the first one', async () => {
    expect(partOf(await ask({ part: 2 })).number).toBe(2);
    await changeSpeech();
    expect((await ask({ part: 2 })).text).toBe(CHANGED);
  });
});

describe('the request of chosen scenes', () => {
  const HALL = { sceneIds: [HALL_SCENE] };
  beforeEach(async () => {
    await keepParcel(id);
    await addHallScene(id);
  });

  it('holds the kept scenes as the storyboard so far', async () => {
    const text = await wholeRequest(HALL);
    const base = text.split('===== THE STORYBOARD SO FAR, AS YOUR OWN EARLIER ANSWER =====')[1] ?? '';
    expect(base).toContain('"warehouse"');
    expect(base).toContain('"delivery"');
  });

  it('stays on its base when another version is current by then', async () => {
    const before = await wholeRequest(HALL);
    const { total } = partOf(await ask(HALL));
    // Its answer holds no scenes: a request on this version would be refused or read otherwise.
    const kept = await store.readVersion(id, 'v1');
    if (kept === null) throw new Error('no v1');
    const { mode, input, costUsd, seconds } = kept.version;
    await store.addVersion(id, { mode, input, costUsd, seconds, answer: JSON.stringify({ scenes: [] }), project: null });
    expect((await store.readStoryboard(id))?.currentVersionId).toBe('v2');
    let rest = '';
    for (let part = 2; part <= total; part += 1) rest += partOf(await ask({ ...HALL, part })).content;
    expect(before.endsWith(rest)).toBe(true);
  });
});

describe('the request of a first run of chosen scenes', () => {
  it('has changed when the storyboard has a version by now', async () => {
    const first = { sceneIds: ['scene-1'] };
    await ask(first);
    await keepParcel(id);
    for (let time = 1; time <= 2; time += 1) expect(await ask({ ...first, part: 2 })).toMatchObject({ isError: true, text: CHANGED });
    expect(partOf(await ask(first)).number).toBe(1);
    expect(partOf(await ask({ ...first, part: 2 })).number).toBe(2);
  });
});

describe('a request that cannot be made', () => {
  it('says why', async () => {
    expect((await ask({ mode: 'animated', sceneIds: ['scene-1'] })).text).toContain('needs an animated draft as its base, and there is none yet.');
    await keepParcel(id);
    expect((await ask({ mode: 'animated', sceneIds: ['scene-1'] })).text).toContain('and v1 holds key frames.');
    expect((await ask({ baseVersionId: 'v1' })).text).toContain('baseVersionId goes with sceneIds.');
    expect((await ask({ mode: 'update' })).isError).toBe(true);

    const setSpeech = (speech: string) => store.editStoryboard(id, ({ scenes }) => ({ scenes: scenes.map((scene) => ({ ...scene, speech })) }));
    await setSpeech('We answer every customer within one hour of the first question. '.repeat(120));
    expect((await ask()).text).toMatch(/^The storyboard is too long for one run.* Choose scenes with sceneIds\.$/);
    await setSpeech('');
    expect(await ask()).toMatchObject({ isError: true, text: expect.stringContaining('no words') });
  });
});
