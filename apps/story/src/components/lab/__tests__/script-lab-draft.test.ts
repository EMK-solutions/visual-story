// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { voiceTranscript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { VoiceRecord } from '@/lib/voice-record';
import { ScriptLab } from '../ScriptLab';
import type { TestRun } from '../test-runs';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), saveVoiceLines: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn(), speakScript: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
const labApi = vi.hoisted(() => ({ draftFromNarration: vi.fn(), saveScript: vi.fn() }));
/** The files of the lab, as `name.kind`. */
const files = new Map<string, string>();
let isScriptReadable = true;
const readFile = async (name: string, kind = 'script') => {
  if (kind === 'script' && !isScriptReadable) throw new Error('The saved files could not be read.');
  return files.get(`${name}.${kind}`) ?? null;
};
const recording = vi.hoisted(() => ({ openRecording: vi.fn() }));
vi.mock('../../voice/recording', async (original) => ({ ...(await original<typeof import('../../voice/recording')>()), ...recording }));
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  ...labApi,
  fetchScriptNames: async (kind = 'script') => [...files.keys()].filter((key) => key.endsWith(`.${kind}`)).map((key) => key.slice(0, -kind.length - 1)),
  fetchScript: (name: string, kind?: string) => readFile(name, kind),
  fetchIfThere: (name: string, kind: string) => readFile(name, kind),
}));

// The whole lab is rendered, which takes over 5 s on the CI machine.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

const transcript = voiceTranscript('voice-clean-read');
/** A script of two segments that the voice speaks. */
const LINES = [transcript.words.slice(0, 6), transcript.words.slice(6, 12)].map((words) => words.map((word) => word.text).join(' ').replace(/[.,?!]/g, ''));
const SCRIPT = LINES.join('\n');
const SPEC = `# Lantern\n\n## Light\n### Key snapshot: lantern\n- layout: center\n- items: Lantern (lamp)\n- say:\n  - ${LINES[0]}\n  + ${LINES[1]}\n`;
const answer = { ok: true, attempts: 1, issues: [], outline: SPEC, guideVersion: 'g', provider: 'openai', model: 'gpt-6.2-sol', usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 }, costUsd: null, seconds: 1 };
const voices = new Map<string, VoiceRecord | null>();
const runs = new Map<string, TestRun>();

beforeEach(() => {
  files.clear();
  isScriptReadable = true;
  voices.clear();
  runs.clear();
  labApi.saveScript.mockReset().mockImplementation(async (name: string, text: string, kind = 'script') => void files.set(`${name}.${kind}`, `${text}\n`));
  labApi.draftFromNarration.mockReset().mockResolvedValue(answer);
  voiceApi.fetchVoice.mockImplementation(async (name: string) => ({ hasSound: voices.has(name), record: voices.get(name) ?? null, origin: voices.has(name) ? { source: 'generated', voice: 'Sulafat' } : {} }));
  voiceApi.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
  voiceApi.speakScript.mockReset().mockImplementation(async ({ name, text }: { name: string; text: string }) => {
    files.set(`${name}.narration`, `${text}\n`);
    voices.set(name, null);
    return 'made';
  });
  voiceApi.transcribeVoice.mockReset().mockImplementation(async (name: string) => {
    const record: VoiceRecord = { service: 'test', lines: LINES, transcript, source: 'generated' };
    voices.set(name, record);
    return record;
  });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  const providers = [{ id: 'openai', label: 'OpenAI', hasKey: true, defaultModel: 'gpt-6-luna', models: [{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }, { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' }] }];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/models') return new Response(JSON.stringify({ providers, defaultChoice: { provider: 'openai', model: 'gpt-6-luna' } }));
    if (!url.startsWith('/api/test-runs')) throw new Error('No server in this test.');
    if (init?.method !== 'POST') return new Response(JSON.stringify({ runs: [] }));
    const { run } = JSON.parse(String(init.body)) as { run: TestRun };
    runs.set(run.id, run);
    return new Response('{}');
  }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  Element.prototype.scrollIntoView = () => undefined;
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const scriptFile = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Script file', hidden: true }).value;
const tab = (name: string) => screen.getByRole('tab', { name }).getAttribute('aria-selected');
const draftButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Draft animation' });

async function press() {
  render(createElement(ScriptLab, { initialName: null }));
  fireEvent.click(screen.getByRole('radio', { name: 'Use my script' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Script text' }), { target: { value: SCRIPT } });
  expect(await screen.findByText('Pictures by GPT-6 Luna. GPT-6.2 Sol groups a script better; choose it under Test runs.')).not.toBeNull();
  fireEvent.click(draftButton());
}

it('makes a story of a script with one press: it is saved, and open on the Play tab with its voice and its run', async () => {
  await press();
  expect(draftButton().disabled).toBe(true);
  await waitFor(() => expect(tab('play')).toBe('true'));
  const name = scriptFile();
  expect(name).not.toBe('');
  expect(['narration', 'spec', 'script', 'review'].every((kind) => files.has(`${name}.${kind}`))).toBe(true);
  expect(labApi.draftFromNarration.mock.calls[0]![0]).toMatchObject({ text: SCRIPT, seconds: [expect.any(Number), expect.any(Number)] });

  // It plays on the voice, paused at the start, with captions.
  expect(await screen.findByTestId('story-sound')).not.toBeNull();
  expect(screen.getByRole('button', { name: 'Generated voice' })).not.toBeNull();
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /captions/i }).checked).toBe(true);

  const [run] = [...runs.values()];
  expect(run).toMatchObject({ kind: 'spec', brief: SCRIPT, narration: { name }, model: { provider: 'openai', model: 'gpt-6.2-sol' } });
  expect(run!.scripts).toHaveLength(1);
  expect(screen.getAllByRole('button').find((button) => button.getAttribute('aria-current') === 'true')?.textContent).toContain(LINES[0]);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Script text' }).value.trim()).toBe(SCRIPT);
  expect(draftButton().disabled).toBe(false);

  // Pressed again, it asks first, and No changes nothing.
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  labApi.saveScript.mockClear();
  fireEvent.click(draftButton());
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(draftButton().disabled).toBe(false));
  expect(labApi.saveScript).not.toHaveBeenCalled();
  expect(labApi.draftFromNarration).toHaveBeenCalledTimes(1);
});

it('keeps the new story, its voice and its run when its spec is edited by hand', async () => {
  await press();
  await waitFor(() => expect(tab('play')).toBe('true'));
  const name = scriptFile();
  const edited = SPEC.replace('- items', '- size: small\n- items');
  fireEvent.change(screen.getByRole('textbox', { name: 'Storyboard spec' }), { target: { value: edited } });
  labApi.saveScript.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Show storyboard' }));
  expect(scriptFile()).toBe(name);
  expect(screen.getByText(`${name} · not saved`)).not.toBeNull();
  await waitFor(() => expect([...runs.values()].map((run) => run.scripts.map((attempt) => attempt.outline))).toEqual([[SPEC, edited]]));
  expect(labApi.saveScript).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab', { name: 'play' }));
  expect(await screen.findByTestId('story-sound')).not.toBeNull();
});

it('leaves the story on screen alone when the draft fails, and lists the attempt in Test runs', async () => {
  labApi.draftFromNarration.mockResolvedValue({ ...answer, ok: false, attempts: 3, issues: ['1.1: too many'], outline: null });
  await press();
  expect((await screen.findByRole('alert')).textContent).toContain('made no draft that passes the checks in 3 attempts:\n1.1: too many');
  expect(tab('storyboard')).toBe('true');
  expect(scriptFile()).toBe('');
  expect([...files.keys()].map((key) => key.split('.')[1])).toEqual(['narration']);
  await waitFor(() => expect([...runs.values()]).toMatchObject([{ outline: { ok: false } }]));
  expect(screen.getAllByRole('button').every((button) => button.getAttribute('aria-current') !== 'true')).toBe(true);
});

it('stays on the Storyboard tab when the finished story can not be opened, and says why', async () => {
  labApi.saveScript.mockImplementation(async (name: string, text: string, kind = 'script') => {
    files.set(`${name}.${kind}`, `${text}\n`);
    if (kind === 'review') isScriptReadable = false;
  });
  await press();
  expect(await screen.findByText('The saved files could not be read.')).not.toBeNull();
  await waitFor(() => expect(draftButton().disabled).toBe(false));
  expect(tab('storyboard')).toBe('true');
  expect(scriptFile()).toBe('');
});

it('makes no draft while a recording is not saved, and no recording while a draft is made', async () => {
  await press();
  await waitFor(() => expect(tab('play')).toBe('true'));
  await waitFor(() => expect(draftButton().disabled).toBe(false));
  recording.openRecording.mockResolvedValue({ stop: async () => ({ wav: new Blob(['sound']), durationSeconds: 2, isSilent: false }), cancel: () => undefined, level: () => 0.5, elapsedSeconds: () => 1 });
  const button = (name: string) => screen.findByRole<HTMLButtonElement>('button', { name, hidden: true });
  fireEvent.click(await button('Record my voice'));
  const reason = await screen.findByText(/Transcribe or discard the recording in 4 · Voice first/);
  expect(draftButton().disabled).toBe(true);
  expect(draftButton().getAttribute('aria-describedby')).toBe(reason.id);
  fireEvent.click(await button('Stop'));
  const discard = await button('Discard');
  expect(draftButton().disabled).toBe(true);
  fireEvent.click(discard);
  await waitFor(() => expect(draftButton().disabled).toBe(false));

  vi.spyOn(window, 'confirm').mockReturnValue(true);
  labApi.draftFromNarration.mockReturnValue(new Promise(() => undefined));
  fireEvent.click(draftButton());
  await waitFor(() => expect(draftButton().disabled).toBe(true));
  expect((await button('Record my voice')).disabled).toBe(true);
});
