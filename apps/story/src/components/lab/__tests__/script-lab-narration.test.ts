// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { compileScript, compileStoryboardSpec, parseStoryboardSpec, storyLines, voiceTranscript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import script from '../../../../scripts/uc-voice-001.script.json';
import { ScriptLab } from '../ScriptLab';
import { frameKey, withFrames, EMPTY_REVIEW } from '../review';
import type { TestRun } from '../test-runs';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn(), speakScript: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
const labApi = vi.hoisted(() => ({ reviseSpec: vi.fn(), saveScript: vi.fn(), draftFromNarration: vi.fn(), draftSpec: vi.fn() }));
/** The test runs that were saved, the latest version of each, and the ones the set starts with. */
const savedRuns = new Map<string, TestRun>();
let firstRuns: TestRun[] = [];
let isRunSaved = true;
/** The files of the lab, as `name.kind`. */
const files = new Map<string, string>();
const namesOf = (kind: string) => [...files.keys()].filter((key) => key.endsWith(`.${kind}`)).map((key) => key.slice(0, -kind.length - 1));
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  ...labApi,
  fetchScriptNames: async (kind = 'script') => namesOf(kind),
  fetchScript: async (name: string, kind = 'script') => files.get(`${name}.${kind}`),
  fetchIfThere: async (name: string, kind: string) => files.get(`${name}.${kind}`) ?? null,
}));

// The whole lab is rendered, which takes over 5 s on the CI machine.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  files.clear();
  savedRuns.clear();
  firstRuns = [];
  isRunSaved = true;
  labApi.draftFromNarration.mockReset();
  labApi.draftSpec.mockReset();
  files.set('story.script', JSON.stringify(script));
  files.set('my-script.narration', 'Saved words here.');
  labApi.reviseSpec.mockReset();
  labApi.saveScript.mockReset().mockImplementation(async (name: string, text: string, kind = 'script') => void files.set(`${name}.${kind}`, `${text}\n`));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith('/api/test-runs')) throw new Error('No server in this test.');
    if (init?.method !== 'POST') return new Response(JSON.stringify({ runs: firstRuns }));
    if (!isRunSaved) return new Response('{}', { status: 500 });
    const { run } = JSON.parse(String(init.body)) as { run: TestRun };
    savedRuns.set(run.id, run);
    return new Response('{}');
  }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  Element.prototype.scrollIntoView = () => undefined;
  voiceApi.fetchVoice.mockResolvedValue({ hasSound: false, record: null, origin: {} });
  voiceApi.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });

it('starts with Describe it, keeps the brief when switching to Use my script and back, and offers the lines of the open story', async () => {
  render(createElement(ScriptLab, { initialName: 'story' }));
  await waitFor(() => expect(screen.getByTestId('compile-summary')).not.toBeNull());

  expect(screen.getByRole('radiogroup', { name: 'Start from' })).not.toBeNull();
  expect(radio('Describe it').checked).toBe(true);
  fireEvent.change(screen.getByRole('textbox', { name: 'Brief' }), { target: { value: 'A story about three priorities.' } });

  fireEvent.click(radio('Use my script'));
  expect(screen.queryByRole('textbox', { name: 'Brief' })).toBeNull();
  expect(screen.getByRole('textbox', { name: 'Script text' })).not.toBeNull();
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Saved script' }).textContent).toContain('my-script'));
  // The voice of the open story is loaded while this panel is open.
  await waitFor(() => expect(voiceApi.fetchVoice).toHaveBeenCalledWith('story'));
  expect(await screen.findByRole('button', { name: /^Use the lines of/ })).not.toBeNull();

  fireEvent.click(radio('Describe it'));
  expect((screen.getByRole('textbox', { name: 'Brief' }) as HTMLTextAreaElement).value).toBe('A story about three priorities.');

  fireEvent.click(radio('Use my script'));
  fireEvent.click(await screen.findByRole('button', { name: /^Use the lines of/ }));
  expect((screen.getByRole('textbox', { name: 'Script text' }) as HTMLTextAreaElement).value).not.toBe('');
  expect((screen.getByRole('button', { name: 'Make voice' }) as HTMLButtonElement).disabled).toBe(false);
});

const WORDS = ['The lantern hangs outside.', 'It shines at night.'];
const specWith = (more = '') => `# Lantern\n\n## Light\n### Key snapshot: lantern\n- layout: center${more}\n- items: Lantern (lamp)\n- say:\n  - ${WORDS[0]}\n  + ${WORDS[1]}\n`;
const REVISED = specWith('\n- size: large');

function scriptOf(spec: string) {
  const parsed = parseStoryboardSpec(spec);
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  if (!parsed.ok || !compiled.ok) throw new Error('The spec of the test has issues');
  return compiled.script;
}

const review = withFrames(EMPTY_REVIEW, [{ section: 'Light', frame: 1, line: WORDS.join(' '), verdict: 'changes', note: 'Larger', hash: 'x' }]);

function saveLantern(hasScript: boolean) {
  files.delete('story.script');
  files.set('lantern.script', JSON.stringify(scriptOf(specWith())));
  files.set('lantern.spec', specWith());
  files.set('lantern.review', JSON.stringify(review));
  if (hasScript) files.set('lantern.narration', `${WORDS.join('\n')}\n`);
}

const answer = { ok: true, attempts: 1, issues: [], outline: REVISED, guideVersion: 'g', notApplied: [], removed: [], moved: [], unchanged: false, provider: 'openai', model: 'm', usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 }, costUsd: null, seconds: 1 };
const reviseButton = () => screen.findByRole('button', { name: 'Revise with notes (1)' });
const scriptFile = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Script file', hidden: true }).value;
const specText = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Storyboard spec' }).value;
const savedKinds = () => labApi.saveScript.mock.calls.map(([name, , kind]) => `${name}.${kind}`);

const saveUnder = (name: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Save as', hidden: true }), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: 'Save', hidden: true }));
};

it('revises a story with a script in its words, and saves it under its name, so the voice stays', async () => {
  saveLantern(true);
  const lines = storyLines(compileScript(scriptOf(specWith()))).map((line) => line.text);
  voiceApi.fetchVoice.mockResolvedValue({ hasSound: true, record: { service: 'test', lines, transcript: voiceTranscript('voice-clean-read') }, origin: { source: 'generated', voice: 'Sulafat' } });
  labApi.reviseSpec.mockResolvedValue(answer);
  render(createElement(ScriptLab, { initialName: 'lantern' }));
  fireEvent.click(await reviseButton());

  await waitFor(() => expect(savedKinds()).toEqual(['lantern.spec', 'lantern.script', 'lantern.review']));
  expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ spec: specWith(), keepWords: true, notes: [{ scene: 1, snapshot: 1, note: 'Larger' }] });
  expect(files.get('lantern.spec')).toBe(`${REVISED}\n`);
  expect(JSON.parse(files.get('lantern.script')!)).toEqual(JSON.parse(JSON.stringify(scriptOf(REVISED))));
  expect(JSON.parse(files.get('lantern.review')!).frames[frameKey('Light', 1)]).toBeUndefined();
  expect(files.get('lantern.narration')).toBe(`${WORDS.join('\n')}\n`);

  await waitFor(() => expect(specText()).toBe(`${REVISED}\n`));
  expect(scriptFile()).toBe('lantern');
  // A story with a script opens on its script.
  expect(radio('Use my script').checked).toBe(true);
  expect((screen.getByRole('textbox', { name: 'Script text' }) as HTMLTextAreaElement).value).toBe(`${WORDS.join('\n')}\n`);
  expect(await screen.findByText(/Voice: Sulafat · saved as lantern/)).not.toBeNull();
});

it('keeps the revision on screen when it can not be saved', async () => {
  saveLantern(true);
  labApi.reviseSpec.mockResolvedValue(answer);
  labApi.saveScript.mockRejectedValue(new Error('No room on the disk.'));
  render(createElement(ScriptLab, { initialName: 'lantern' }));
  fireEvent.click(await reviseButton());
  expect(await screen.findByText('No room on the disk.')).not.toBeNull();
  expect(specText()).toBe(REVISED);
  expect(scriptFile()).toBe('lantern');
});

it('saves the revision of a story that was left meanwhile, and stays with the other one', async () => {
  saveLantern(true);
  files.set('other.script', JSON.stringify(script));
  files.set('other.spec', specWith('\n- size: small'));
  let finish: (value: typeof answer) => void = () => undefined;
  labApi.reviseSpec.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
  render(createElement(ScriptLab, { initialName: 'lantern' }));
  fireEvent.click(await reviseButton());
  fireEvent.change(screen.getByRole('combobox', { name: 'Script file', hidden: true }), { target: { value: 'other' } });
  await waitFor(() => expect(scriptFile()).toBe('other'));
  finish(answer);
  expect(await screen.findByText('The revision is saved as "lantern". The version before is in Test runs.')).not.toBeNull();
  expect(files.get('lantern.spec')).toBe(`${REVISED}\n`);
  expect(scriptFile()).toBe('other');
  expect(specText()).toBe(files.get('other.spec'));
});

it('revises a story without a script as before: no name, and nothing is saved', async () => {
  saveLantern(false);
  labApi.reviseSpec.mockResolvedValue(answer);
  render(createElement(ScriptLab, { initialName: 'lantern' }));
  fireEvent.click(await reviseButton());
  await waitFor(() => expect(specText()).toBe(REVISED));
  expect(labApi.reviseSpec.mock.calls[0]![0]).not.toHaveProperty('keepWords');
  expect(labApi.saveScript).not.toHaveBeenCalled();
  expect(scriptFile()).toBe('');
});

describe('the version before a revision', () => {
  beforeEach(() => {
    saveLantern(true);
    labApi.reviseSpec.mockResolvedValue(answer);
  });

  it('is kept as a test run before anything is replaced, and can be opened', async () => {
    const before = { script: files.get('lantern.script')!, spec: files.get('lantern.spec')!, review: files.get('lantern.review')! };
    labApi.saveScript.mockImplementation(async (name: string, text: string, kind = 'script') => {
      expect(savedRuns.size).toBe(1);
      files.set(`${name}.${kind}`, text);
    });
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    fireEvent.click(await reviseButton());
    expect(await screen.findByText(/The version before is in Test runs\./)).not.toBeNull();
    expect(savedKinds()).toHaveLength(3);
    const [kept] = [...savedRuns.values()];
    expect(kept).toMatchObject({ kind: 'spec', brief: files.get('lantern.narration'), narration: { name: 'lantern', seconds: null }, outline: { ok: true, text: before.spec }, review: JSON.parse(before.review) });
    expect(kept!.scripts.map((attempt) => attempt.script)).toEqual([JSON.parse(before.script)]);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(WORDS[0]!) }));
    await waitFor(() => expect(specText()).toBe(before.spec));
    expect(await reviseButton()).not.toBeNull();
  });

  it('stays in its file when it can not be kept', async () => {
    isRunSaved = false;
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    fireEvent.click(await reviseButton());
    expect(await screen.findByText('Could not save the test run (500)')).not.toBeNull();
    expect(labApi.saveScript).not.toHaveBeenCalled();
    expect(specText()).toBe(REVISED);
  });
});

it('keeps the words of a demo with a script file in its revisions, which lose its name and are not saved by themselves', async () => {
  saveLantern(true);
  for (const kind of ['script', 'spec', 'review', 'narration']) files.set(`uc-lantern.${kind}`, files.get(`lantern.${kind}`)!);
  labApi.reviseSpec.mockResolvedValue(answer);
  render(createElement(ScriptLab, { initialName: 'uc-lantern' }));
  fireEvent.click(await reviseButton());
  await waitFor(() => expect(specText()).toBe(REVISED));
  expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ keepWords: true });
  expect(labApi.saveScript).not.toHaveBeenCalled();
  expect(scriptFile()).toBe('');

  // Its script still goes along when it gets a name of its own.
  saveUnder('lamp');
  await waitFor(() => expect(scriptFile()).toBe('lamp'));
  expect(files.get('lamp.narration')?.trim()).toBe(WORDS.join('\n'));
  expect(savedKinds().every((file) => file.startsWith('lamp.'))).toBe(true);
});

describe('Save as', () => {
  beforeEach(() => saveLantern(true));

  it('copies the script of the story, so a later revision keeps the words', async () => {
    labApi.reviseSpec.mockResolvedValue(answer);
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    await reviseButton();
    saveUnder('lamp');
    await waitFor(() => expect(scriptFile()).toBe('lamp'));
    expect(files.get('lamp.narration')?.trim()).toBe(WORDS.join('\n'));
    fireEvent.click(await reviseButton());
    await waitFor(() => expect(labApi.reviseSpec).toHaveBeenCalledWith(expect.objectContaining({ keepWords: true }), null));
  });

  it.each([[false, 'Other words.', 'lantern'], [true, WORDS.join('\n'), 'lamp']])('asks before another script of that name is replaced (yes: %s)', async (isYes, text, open) => {
    files.set('lamp.narration', 'Other words.');
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(isYes);
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    await reviseButton();
    saveUnder('lamp');
    await waitFor(() => expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('A script is already saved as "lamp"')));
    await waitFor(() => expect(scriptFile()).toBe(open));
    expect(files.get('lamp.narration')?.trim()).toBe(text);
    expect(files.has('lamp.script')).toBe(isYes);
  });
});

describe('a run that was drafted from a script', () => {
  const at = '2026-12-14T10:00:00.000Z';
  const run: TestRun = {
    id: 'run-1', set: 'set-1', createdAt: at, updatedAt: at, brief: WORDS.join('\n'), kind: 'spec',
    narration: { name: 'lantern', seconds: null },
    outline: { at, ok: true, text: specWith(), issues: [] },
    scripts: [{ at, trigger: 'compile', outline: specWith(), outlineEdited: false, ok: true, fallback: null, issues: [], script: scriptOf(specWith()) }],
    review,
    feedback: '',
  };
  const runButton = () => screen.findByRole('button', { name: /10:00/ });

  beforeEach(async () => {
    saveLantern(true);
    firstRuns = [run];
    labApi.reviseSpec.mockResolvedValue(answer);
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    await reviseButton();
    fireEvent.click(await runButton());
    await waitFor(() => expect(scriptFile()).toBe(''));
  });

  it('keeps its words in a revision, which is not saved without a name', async () => {
    fireEvent.click(await reviseButton());
    await waitFor(() => expect(specText()).toBe(REVISED));
    expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ keepWords: true });
    expect(labApi.saveScript).not.toHaveBeenCalled();
  });

  it('is saved under another name with its script', async () => {
    saveUnder('lamp');
    await waitFor(() => expect(scriptFile()).toBe('lamp'));
    expect(['script', 'spec', 'review'].every((kind) => files.has(`lamp.${kind}`))).toBe(true);
    expect(files.get('lamp.narration')).toBe(`${WORDS.join('\n')}\n`);
  });

  it('is not put into the brief', () => {
    fireEvent.click(radio('Describe it'));
    expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Brief' }).value).toBe('');
  });

  it('stays active when its story is revised and opened again', async () => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Save as', hidden: true }), { target: { value: 'lantern' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save', hidden: true }));
    await waitFor(() => expect(scriptFile()).toBe('lantern'));
    labApi.saveScript.mockClear();
    fireEvent.click(await reviseButton());
    await waitFor(() => expect(specText()).toBe(`${REVISED}\n`));
    expect(savedKinds()).toEqual(['lantern.spec', 'lantern.script', 'lantern.review']);
    expect((await runButton()).getAttribute('aria-current')).toBe('true');
  });
});

describe('Rerun of a run that was drafted from a script', () => {
  const at = '2026-12-14T10:00:00.000Z';
  const run: TestRun = { id: 'run-1', set: 'set-1', createdAt: at, updatedAt: at, brief: WORDS.join('\n'), kind: 'spec', narration: { name: 'lantern', seconds: [2, 1.5] }, outline: { at, ok: false, text: null, issues: ['x'] }, scripts: [], review: EMPTY_REVIEW, feedback: '' };

  it('sends the same script and seconds to the chosen model, and shows the result unsaved', async () => {
    saveLantern(true);
    firstRuns = [run];
    const server = vi.mocked(fetch).getMockImplementation()!;
    const providers = [{ id: 'openai', label: 'OpenAI', hasKey: true, defaultModel: 'm', models: [{ id: 'm', label: 'M' }] }];
    vi.mocked(fetch).mockImplementation(async (url, init) => (url === '/api/models' ? new Response(JSON.stringify({ providers, defaultChoice: { provider: 'openai', model: 'm' } })) : server(url, init)));
    labApi.draftFromNarration.mockResolvedValue({ ...answer, outline: specWith('\n- size: small') });
    render(createElement(ScriptLab, { initialName: 'lantern' }));
    await reviseButton();
    fireEvent.click(await screen.findByRole('button', { name: /10:00/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Rerun on/ }));
    await waitFor(() => expect(specText()).toBe(specWith('\n- size: small')));
    expect(labApi.draftFromNarration).toHaveBeenCalledExactlyOnceWith({ text: WORDS.join('\n'), seconds: [2, 1.5] }, { provider: 'openai', model: 'm' });
    expect(labApi.draftSpec).not.toHaveBeenCalled();
    expect(labApi.saveScript).not.toHaveBeenCalled();
    expect(scriptFile()).toBe('');
    expect([...savedRuns.values()].at(-1)).toMatchObject({ rerunOf: 'run-1', narration: run.narration, kind: 'spec' });
  });
});
