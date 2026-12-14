// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import { EMPTY_REVIEW } from '../review';
import type { TestRun } from '../test-runs';
import { useAnimationDraft, type AnimationDraft } from '../use-animation-draft';
import { useNarration } from '../use-narration';
import type { SavedVoice } from '../use-saved-voice';

/** Every call that changes or sends something, in order, as `what name`. */
let calls: string[];
/** The files, as `name.kind`. */
let files: Map<string, string>;
let voices: Map<string, { record: VoiceRecord | null; isOwn?: boolean; lines?: string[] }>;

const api = vi.hoisted(() => ({
  fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), saveVoiceLines: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn(), speakScript: vi.fn(),
  fetchScriptNames: vi.fn(), fetchScript: vi.fn(), fetchIfThere: vi.fn(), saveScript: vi.fn(), draftFromNarration: vi.fn(),
}));
vi.mock('../voice-api', () => api);
vi.mock('../lab-api', () => api);

const TEXT = 'Alpha beta gamma. Delta epsilon zeta.';
const LINES = ['Alpha beta gamma.', 'Delta epsilon zeta.'];
const NAME = 'alpha-beta-gamma-delta-epsilon-zeta';
const SPEC = `# Greek\n\n## Letters\n### Key snapshot: alpha\n- layout: center\n- items: Alpha (lamp)\n- say:\n  - ${LINES[0]}\n  + ${LINES[1]}\n`;
const words = TEXT.split(' ').map((text, index) => ({ text, startSeconds: index, endSeconds: index + 0.5 }));
const recordOf = (lines = LINES): VoiceRecord => ({ service: 'test', lines, transcript: { words, durationSeconds: 6 } });
const answer = { ok: true, attempts: 1, issues: [] as string[], outline: SPEC, guideVersion: 'g', provider: 'openai', model: 'gpt-6.2-sol', usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 }, costUsd: null, seconds: 1 };
const model = { provider: 'openai' as const, model: 'gpt-6.2-sol' };
const storyVoice = { hasSound: false, sound: null, record: null, origin: {}, isLoading: false, busy: false, problem: null, isLoadFailed: false, reload: () => undefined } as unknown as SavedVoice;
const STORY = { name: null, voice: storyVoice };
const aMoment = () => new Promise((resolve) => setTimeout(resolve, 20));
const RUN = { id: 'run-1' } as TestRun;

beforeEach(() => {
  calls = [];
  files = new Map();
  voices = new Map();
  Object.values(api).forEach((fn) => fn.mockReset());
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  api.fetchScriptNames.mockImplementation(async (kind = 'script') => [...files.keys()].filter((key) => key.endsWith(`.${kind}`)).map((key) => key.slice(0, -kind.length - 1)));
  api.fetchScript.mockImplementation(async (name: string, kind: string) => files.get(`${name}.${kind}`));
  api.saveScript.mockImplementation(async (name: string, text: string, kind: string) => {
    calls.push(`save ${name}.${kind}`);
    files.set(`${name}.${kind}`, text);
  });
  api.fetchVoice.mockImplementation(async (name: string) => {
    const voice = voices.get(name);
    return { hasSound: voice !== undefined, record: voice?.record ?? null, origin: voice && !voice.isOwn ? { source: 'generated', voice: 'Sulafat' } : {} };
  });
  api.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
  api.speakScript.mockImplementation(async ({ name, text, replaceRecording }: { name: string; text: string; replaceRecording: boolean }) => {
    if (voices.get(name)?.isOwn && !replaceRecording) return 'own-recording';
    await aMoment();
    calls.push(`speak ${name}`);
    files.set(`${name}.narration`, text);
    voices.set(name, { record: null });
    return 'made';
  });
  api.transcribeVoice.mockImplementation(async (name: string) => {
    await aMoment();
    calls.push(`times ${name}`);
    const voice = voices.get(name);
    voices.set(name, { ...voice, record: recordOf(voice?.lines) });
    return recordOf();
  });
  api.saveVoiceLines.mockImplementation(async (name: string) => void calls.push(`lines ${name}`));
  api.draftFromNarration.mockImplementation(async () => {
    calls.push('model');
    return answer;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Presses the button and waits for the end. Not in one `act`: the panel must render between the calls, as it does in the browser. */
async function runOf(result: { current: { draft: AnimationDraft } }): Promise<void> {
  let isOver = false;
  act(() => void result.current.draft.run().then(() => (isOver = true)));
  await waitFor(() => expect({ isOver, phase: result.current.draft.phase }).toEqual({ isOver: true, phase: null }));
}

function setup() {
  const onAttempt = vi.fn((): TestRun | null => RUN);
  const onSaved = vi.fn(async (name: string) => void calls.push(`show ${name}`));
  const hook = renderHook(() => {
    const narration = useNarration(STORY);
    return { narration, draft: useAnimationDraft({ narration, model, onAttempt, onSaved }) };
  });
  return { ...hook, onAttempt, onSaved, draft: () => runOf(hook.result) };
}

/** A panel that holds the saved script `my-script`, with this voice. */
async function withScript(voice?: { record: VoiceRecord | null; isOwn?: boolean; lines?: string[] }, text = TEXT) {
  files.set('my-script.narration', text);
  if (voice) voices.set('my-script', voice);
  const panel = setup();
  await act(() => panel.result.current.narration.open('my-script'));
  return panel;
}
const STORY_FILES = (name: string) => ['narration', 'spec', 'script', 'review'].map((kind) => `save ${name}.${kind}`);

describe('the voice', () => {
  it('is made for a new script, then its times, then the pictures, and the story is saved and shown', async () => {
    const { result, draft, onAttempt, onSaved } = setup();
    act(() => result.current.narration.setText(TEXT));
    await draft();
    expect(calls).toEqual([`speak ${NAME}`, `times ${NAME}`, 'model', ...STORY_FILES(NAME), `show ${NAME}`]);
    expect(api.draftFromNarration).toHaveBeenCalledExactlyOnceWith({ text: TEXT, seconds: [3, 3] }, model);
    expect(onAttempt).toHaveBeenCalledExactlyOnceWith(TEXT, [3, 3], answer, NAME);
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(NAME, RUN);
    expect(files.get(`${NAME}.narration`)).toBe(TEXT);
    expect(files.get(`${NAME}.spec`)).toBe(SPEC);
    expect(JSON.parse(files.get(`${NAME}.script`)!)).toHaveProperty('scenes');
    expect(JSON.parse(files.get(`${NAME}.review`)!)).toEqual(EMPTY_REVIEW);
    expect(result.current.draft).toMatchObject({ phase: null, note: null, problem: null });
    expect(result.current.draft.done.map((item) => item.phase)).toEqual(['voice', 'times', 'pictures', 'saving']);
    expect(result.current.narration).toMatchObject({ name: NAME, isFromStory: false });
    expect(result.current.narration.saved).toContain(NAME);
  });

  it.each([['generated', false], ['own', true]])('is used as it is when it fits (%s): nothing goes to Google', async (_kind, isOwn) => {
    const confirm = vi.spyOn(window, 'confirm');
    const { draft } = await withScript({ record: recordOf(), isOwn });
    await draft();
    expect(calls).toEqual(['save my-script.narration', 'model', ...STORY_FILES('my-script'), 'show my-script']);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('only gets its times when it has none', async () => {
    const { draft } = await withScript({ record: null, isOwn: true });
    await draft();
    expect(calls.slice(0, 3)).toEqual(['times my-script', 'save my-script.narration', 'model']);
    expect(api.draftFromNarration.mock.calls[0]![0]).toEqual({ text: TEXT, seconds: [3, 3] });
  });

  it('is made again when its times show that it has other words', async () => {
    const { draft } = await withScript({ record: null, lines: ['Other words.'] });
    await draft();
    expect(calls.slice(0, 4)).toEqual(['times my-script', 'speak my-script', 'times my-script', 'model']);
  });

  it('is made again when the text has changed', async () => {
    const { draft } = await withScript({ record: recordOf(['Other words.']) });
    await draft();
    expect(calls.slice(0, 3)).toEqual(['speak my-script', 'times my-script', 'model']);
  });

  it('gets the lines of a script that is cut in another way', async () => {
    const text = 'Alpha beta gamma.\nDelta\nepsilon zeta.';
    const { draft, result } = await withScript({ record: recordOf() });
    act(() => result.current.narration.setText(text));
    await draft();
    expect(calls).toEqual(['save my-script.narration', 'model', ...STORY_FILES('my-script'), 'lines my-script', 'show my-script']);
    expect(api.saveVoiceLines).toHaveBeenCalledWith('my-script', ['Alpha beta gamma.', 'Delta', 'epsilon zeta.']);
  });

  it('does not replace an own recording after No, and asks no model', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { draft, result } = await withScript({ record: recordOf(['Other words.']), isOwn: true });
    await draft();
    expect(calls).toEqual([]);
    expect(result.current.draft).toMatchObject({ phase: null, done: [], note: null, problem: null });
  });
});

describe('without a voice', () => {
  it.each(['Set GEMINI_API_KEY first.', 'The limit is reached.', 'No connection.'])('goes on with estimated times: %s', async (reason) => {
    api.speakScript.mockRejectedValue(new Error(reason));
    const { draft, result } = await withScript();
    await draft();
    expect(calls).toEqual(['save my-script.narration', 'model', ...STORY_FILES('my-script'), 'show my-script']);
    expect(api.draftFromNarration.mock.calls[0]![0]).toEqual({ text: TEXT, seconds: null });
    expect(result.current.draft.note).toBe(`No voice: ${reason.slice(0, -1)}. The draft uses estimated times. Make the voice later and draft again, or play it without sound.`);
    expect(result.current.draft.done.map((item) => item.phase)).not.toContain('voice');
  });

  it('goes on with estimated times when the times are not found, and keeps the sound', async () => {
    api.transcribeVoice.mockRejectedValue(new Error('The transcription failed.'));
    const { draft, result } = await withScript();
    await draft();
    expect(api.draftFromNarration.mock.calls[0]![0]).toEqual({ text: TEXT, seconds: null });
    expect(result.current.draft.note).toBe('The voice is saved, but its times were not found: The transcription failed. The draft uses estimated times.');
    expect(api.deleteVoice).not.toHaveBeenCalled();
    expect(voices.has('my-script')).toBe(true);
    expect(calls.at(-1)).toBe('show my-script');
  });
});

describe('what is saved already', () => {
  const withStory = () => withScript({ record: recordOf() }).then((panel) => {
    files.set('my-script.script', 'old script');
    files.set('my-script.spec', 'old spec');
    return panel;
  });

  it('stays after No: nothing is sent or changed', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { draft } = await withStory();
    api.fetchVoice.mockClear();
    await draft();
    expect(confirm).toHaveBeenCalledExactlyOnceWith('A story is already saved as "my-script". Replace its pictures, your edits and its review with a new draft?');
    expect(calls).toEqual([]);
    expect(api.fetchVoice).not.toHaveBeenCalled();
  });

  it('is replaced after Yes', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { draft } = await withStory();
    await draft();
    expect(files.get('my-script.spec')).toBe(SPEC);
  });

  it('asks about another script that came under the name meanwhile', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { draft, result } = setup();
    act(() => result.current.narration.setText(TEXT));
    api.speakScript.mockRejectedValueOnce(new Error('No connection.'));
    await act(() => result.current.narration.makeVoice());
    files.set(`${NAME}.narration`, 'Not mine.');
    await draft();
    expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('A script is already saved as'));
    expect(calls).toEqual([]);
  });

  it.each([
    ['the model can not be reached', () => api.draftFromNarration.mockRejectedValue(new Error('OpenAI is busy.')), 'OpenAI is busy.'],
    ['no draft passes', () => api.draftFromNarration.mockResolvedValue({ ...answer, ok: false, attempts: 3, issues: ['1.1: too many'] }), 'gpt-6.2-sol made no draft that passes the checks in 3 attempts:\n1.1: too many\nThe last one is in Test runs. Your script and voice are saved.'],
  ])('is not touched when %s', async (_case, prepare, problem) => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { draft, result, onAttempt, onSaved } = await withStory();
    prepare();
    await draft();
    expect(files.get('my-script.script')).toBe('old script');
    expect(files.get('my-script.spec')).toBe('old spec');
    expect(files.has('my-script.review')).toBe(false);
    expect(result.current.draft).toMatchObject({ phase: null, problem });
    expect(result.current.draft.done.map((item) => item.phase)).toEqual(['voice']);
    expect(onAttempt).toHaveBeenCalledTimes(1);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it.each([
    ['names', () => api.fetchScriptNames.mockRejectedValue(new Error('No list.')), 'No list.'],
    ['saved voice', () => api.fetchVoice.mockRejectedValue(new Error('Not readable.')), 'Not readable.'],
  ])('is safe when the %s can not be read: the draft stops before anything is sent', async (_case, prepare, problem) => {
    const { draft, result } = await withScript();
    prepare();
    await draft();
    expect(calls).toEqual([]);
    expect(result.current.draft.problem).toBe(problem);
  });
});

it('tells the problem of a draft that can not be saved', async () => {
  const { draft, result, onSaved } = await withScript({ record: recordOf() });
  api.saveScript.mockImplementation(async (_name: string, _text: string, kind: string) => {
    if (kind === 'spec') throw new Error('No room on the disk.');
  });
  await draft();
  expect(result.current.draft).toMatchObject({ phase: null, problem: 'No room on the disk.' });
  expect(onSaved).not.toHaveBeenCalled();
});

it('never carries the name of a demo, whose lines get a name of their own', async () => {
  voices.set('uc-voice-001', { record: recordOf(), isOwn: true });
  files.set('uc-voice-001.script', '{}');
  const { draft, result } = setup();
  act(() => result.current.narration.useLines('uc-voice-001', LINES));
  await waitFor(() => expect(result.current.narration.voice.sound).not.toBeNull());
  Object.values(api).forEach((fn) => fn.mockClear());
  await draft();
  expect(calls.at(-1)).toBe(`show ${NAME}`);
  expect(JSON.stringify(Object.values(api).map((fn) => fn.mock.calls))).not.toContain('uc-voice-001');
});

it('shows the phase that runs, ignores a second press, and stops when the page is left', async () => {
  let finish: (value: typeof answer) => void = () => undefined;
  api.draftFromNarration.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  const { result, unmount } = await withScript();
  let running: Promise<void> = Promise.resolve();
  act(() => void (running = result.current.draft.run()));
  expect(result.current.draft.phase).toBe('voice');
  await waitFor(() => expect(result.current.draft.phase).toBe('pictures'));
  await act(() => result.current.draft.run());
  expect(api.draftFromNarration).toHaveBeenCalledTimes(1);
  expect(api.speakScript).toHaveBeenCalledTimes(1);
  unmount();
  finish(answer);
  await running;
  expect(files.has('my-script.spec')).toBe(false);
});

it('says nothing about the last draft once another script is open', async () => {
  api.draftFromNarration.mockRejectedValue(new Error('OpenAI is busy.'));
  const { draft, result } = await withScript({ record: recordOf() });
  await draft();
  expect(result.current.draft.problem).toBe('OpenAI is busy.');
  await act(() => result.current.narration.open(null));
  expect(result.current.draft).toMatchObject({ phase: null, done: [], note: null, problem: null });
});
