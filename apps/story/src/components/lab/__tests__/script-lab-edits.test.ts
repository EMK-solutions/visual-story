// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { compileScript, compileStoryboardSpec, parseStoryboardSpec, storyLines, voiceTranscript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScriptLab } from '../ScriptLab';
import { EMPTY_REVIEW } from '../review';
import type { ScriptAttempt, TestRun } from '../test-runs';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn(), speakScript: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
const labApi = vi.hoisted(() => ({ reviseSpec: vi.fn(), saveScript: vi.fn(), draftSpec: vi.fn(), fetchIfThere: vi.fn() }));
/** The test runs that were saved, the latest version of each, and the ones the set starts with. */
const savedRuns = new Map<string, TestRun>();
let firstRuns: TestRun[] = [];
/** The files of the lab, as `name.kind`. */
const files = new Map<string, string>();
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  ...labApi,
  fetchScriptNames: async (kind = 'script') => [...files.keys()].filter((key) => key.endsWith(`.${kind}`)).map((key) => key.slice(0, -kind.length - 1)),
  fetchScript: async (name: string, kind = 'script') => files.get(`${name}.${kind}`),
}));

// The whole lab is rendered, which takes over 5 s on the CI machine.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

const transcript = voiceTranscript('voice-clean-read');
/** A script of two segments that the voice speaks. */
const WORDS = [transcript.words.slice(0, 6), transcript.words.slice(6, 12)].map((words) => words.map((word) => word.text).join(' ').replace(/[.,?!]/g, ''));
const specWith = (size: string, words: readonly string[] = WORDS) => `# Lantern\n\n## Light\n### Key snapshot: lantern\n- layout: center\n${size ? `- size: ${size}\n` : ''}- items: Lantern (lamp)\n- say:\n  - ${words[0]}\n  + ${words[1]}\n`;
const SAVED = specWith('');
const EDITED = specWith('small');
const REVISED = specWith('large');

function scriptOf(spec: string) {
  const parsed = parseStoryboardSpec(spec);
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  if (!parsed.ok || !compiled.ok) throw new Error('The spec of the test has issues');
  return JSON.parse(JSON.stringify(compiled.script)) as unknown;
}

const answer = { ok: true, attempts: 1, issues: [], outline: REVISED, guideVersion: 'g', notApplied: [], removed: [], moved: [], unchanged: false, provider: 'openai', model: 'm', usage: { calls: 1, inputTokens: 1, outputTokens: 1, cachedInputTokens: 0 }, costUsd: null, seconds: 1 };
const at = '2026-12-14T10:00:00.000Z';
const attemptOf = (spec: string, trigger: ScriptAttempt['trigger'] = 'compile'): ScriptAttempt => ({ at, trigger, outline: spec, outlineEdited: false, ok: true, fallback: null, issues: [], script: scriptOf(spec) });
/** A run that was drafted from the script of "lantern". */
const run: TestRun = { id: 'run-1', set: 'set-1', createdAt: at, updatedAt: at, brief: WORDS.join('\n'), kind: 'spec', narration: { name: 'lantern', seconds: null }, outline: { at, ok: true, text: SAVED, issues: [] }, scripts: [attemptOf(SAVED)], review: EMPTY_REVIEW, feedback: '' };

function saveStory(name: string, hasScript = true) {
  files.set(`${name}.script`, JSON.stringify(scriptOf(SAVED)));
  files.set(`${name}.spec`, SAVED);
  files.set(`${name}.review`, JSON.stringify(EMPTY_REVIEW));
  if (hasScript) files.set(`${name}.narration`, `${WORDS.join('\n')}\n`);
}

beforeEach(() => {
  files.clear();
  savedRuns.clear();
  firstRuns = [];
  saveStory('lantern');
  Object.values(labApi).forEach((fn) => fn.mockReset());
  labApi.fetchIfThere.mockImplementation(async (name: string, kind: string) => files.get(`${name}.${kind}`) ?? null);
  labApi.reviseSpec.mockResolvedValue(answer);
  labApi.saveScript.mockImplementation(async (name: string, text: string, kind = 'script') => void files.set(`${name}.${kind}`, `${text}\n`));
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.startsWith('/api/test-runs')) throw new Error('No server in this test.');
    if (init?.method !== 'POST') return new Response(JSON.stringify({ runs: firstRuns }));
    const saved = (JSON.parse(String(init.body)) as { run: TestRun }).run;
    savedRuns.set(saved.id, saved);
    return new Response('{}');
  }));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  Element.prototype.scrollIntoView = () => undefined;
  const lines = storyLines(compileScript(scriptOf(SAVED))).map((line) => line.text);
  voiceApi.fetchVoice.mockImplementation(async (name: string) => (name === 'lantern' ? { hasSound: true, record: { service: 'test', lines, transcript }, origin: { source: 'generated', voice: 'Sulafat' } } : { hasSound: false, record: null, origin: {} }));
  voiceApi.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name, hidden: true });
const scriptFile = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Script file', hidden: true }).value;
const specBox = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Storyboard spec' });
const savedKinds = () => labApi.saveScript.mock.calls.map(([name, , kind]) => `${name}.${kind ?? 'script'}`);

async function openLab(name: string) {
  render(createElement(ScriptLab, { initialName: name }));
  await waitFor(() => expect(scriptFile()).toBe(name));
  await waitFor(() => expect(specBox().value).toBe(files.get(`${name}.spec`)));
}
function editSpec(text: string) {
  fireEvent.change(specBox(), { target: { value: text } });
  fireEvent.click(button('Show storyboard'));
}
function comment(text: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Comment on key snapshot 1.1' }), { target: { value: text } });
  fireEvent.click(button('Needs changes'));
}
async function revise() {
  comment('Larger');
  fireEvent.click(await screen.findByRole('button', { name: 'Revise with notes (1)' }));
  await waitFor(() => expect(specBox().value.trim()).toBe(REVISED.trim()));
}
function saveUnder(name: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Save as', hidden: true }), { target: { value: name } });
  fireEvent.click(button('Save'));
}
async function openRun() {
  fireEvent.click(await screen.findByRole('button', { name: /10:00/ }));
  await waitFor(() => expect(scriptFile()).toBe(''));
}

describe('a spec edited by hand, of a story with a script', () => {
  it('keeps its name and its voice, is shown as not saved, and saves nothing by itself', async () => {
    await openLab('lantern');
    editSpec(EDITED);
    expect(scriptFile()).toBe('lantern');
    expect(screen.getByText('lantern · not saved')).not.toBeNull();
    comment('Larger');
    expect(labApi.saveScript).not.toHaveBeenCalled();
    expect(await screen.findByText('Save the script to keep its frame reviews.')).not.toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'play' }));
    expect(await screen.findByTestId('story-sound')).not.toBeNull();

    saveUnder('lantern');
    await waitFor(() => expect(files.get('lantern.spec')).toBe(`${EDITED}\n`));
    await waitFor(() => expect(screen.queryByText('lantern · not saved')).toBeNull());
  });

  it('is revised in its words and saved under its name; both versions before are kept', async () => {
    await openLab('lantern');
    editSpec(EDITED);
    await revise();
    await waitFor(() => expect(savedKinds()).toEqual(['lantern.spec', 'lantern.script', 'lantern.review']));
    expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ spec: EDITED, keepWords: true });
    expect([...savedRuns.values()].map((kept) => kept.scripts.map((attempt) => attempt.outline))).toEqual([[EDITED, SAVED]]);
    expect(scriptFile()).toBe('lantern');
  });

  it('keeps a word that was changed by hand', async () => {
    await openLab('lantern');
    const words = [WORDS[0]!, 'It glows at night.'];
    editSpec(specWith('small', words));
    await revise();
    expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ spec: specWith('small', words), keepWords: true });
  });

  it('is saved under another name with its script', async () => {
    await openLab('lantern');
    editSpec(EDITED);
    saveUnder('lamp');
    await waitFor(() => expect(scriptFile()).toBe('lamp'));
    expect(files.get('lamp.narration')?.trim()).toBe(WORDS.join('\n'));
    expect(files.get('lantern.spec')).toBe(SAVED);
  });

  it('is logged on the run of the story, and so is its revision', async () => {
    firstRuns = [run];
    await openLab('lantern');
    await openRun();
    saveUnder('lantern');
    await waitFor(() => expect(scriptFile()).toBe('lantern'));
    editSpec(EDITED);
    expect(scriptFile()).toBe('lantern');
    await revise();
    await waitFor(() => expect(files.get('lantern.spec')).toBe(`${REVISED}\n`));
    expect(savedRuns.get('run-1')?.scripts.map((attempt) => attempt.trigger)).toEqual(['compile', 'compile', 'revision']);
  });

  it('keeps the words of a run after a new test set was started', async () => {
    firstRuns = [run];
    await openLab('lantern');
    await openRun();
    fireEvent.click(button('New test set'));
    editSpec(EDITED);
    await revise();
    expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ keepWords: true });
    saveUnder('lamp');
    await waitFor(() => expect(files.get('lamp.narration')?.trim()).toBe(WORDS.join('\n')));
  });

  it('loses its name without a script, as before', async () => {
    files.delete('lantern.narration');
    await openLab('lantern');
    editSpec(EDITED);
    expect(scriptFile()).toBe('');
    expect(screen.getByText('unsaved')).not.toBeNull();
    await revise();
    expect(labApi.reviseSpec.mock.calls[0]![0]).not.toHaveProperty('keepWords');
    expect(labApi.saveScript).not.toHaveBeenCalled();
  });
});

describe('a draft from a description that fails', () => {
  const failed = { ...answer, ok: false, issues: ['1.1: too many'], outline: '# Other\n\n## Light\n### Key snapshot: other\n- layout: nonsense\n' };
  async function describeOther() {
    fireEvent.click(screen.getByRole('radio', { name: 'Describe it' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Brief' }), { target: { value: 'A story about something else.' } });
    fireEvent.click(button('Draft spec'));
    await waitFor(() => expect([...savedRuns.values()].some((saved) => saved.id !== 'run-1')).toBe(true));
  }

  it('leaves the story with a script on screen, and its revision keeps the words and goes to its own run', async () => {
    firstRuns = [run];
    labApi.draftSpec.mockResolvedValue(failed);
    await openLab('lantern');
    await openRun();
    await describeOther();
    expect(specBox().value).toBe(SAVED);
    await revise();
    expect(labApi.reviseSpec.mock.calls[0]![0]).toMatchObject({ spec: SAVED, keepWords: true });
    await waitFor(() => expect(savedRuns.get('run-1')?.scripts.map((attempt) => attempt.trigger)).toEqual(['compile', 'revision']));
    expect([...savedRuns.values()].find((saved) => saved.id !== 'run-1')?.scripts).toEqual([]);
  });

  it('shows its spec in place of a story without a script, as before', async () => {
    files.delete('lantern.narration');
    labApi.draftSpec.mockResolvedValue(failed);
    await openLab('lantern');
    await describeOther();
    await waitFor(() => expect(specBox().value).toBe(failed.outline));
  });
});

describe('the files that a revision replaces', () => {
  async function openSavedRun() {
    firstRuns = [run];
    await openLab('lantern');
    await openRun();
    saveUnder('lantern');
    await waitFor(() => expect(scriptFile()).toBe('lantern'));
  }
  const archived = () => [...savedRuns.values()].filter((saved) => saved.id !== 'run-1');

  it('are not kept again when they are the latest attempt of the run', async () => {
    await openSavedRun();
    await revise();
    await waitFor(() => expect(files.get('lantern.spec')).toBe(`${REVISED}\n`));
    expect(archived()).toEqual([]);
  });

  it.each(['spec', 'script'])('are kept as a test run when the %s was changed on disk', async (kind) => {
    await openSavedRun();
    const other = kind === 'spec' ? EDITED : JSON.stringify(scriptOf(EDITED));
    files.set(`lantern.${kind}`, other);
    await revise();
    expect(await screen.findByText(/The version before is in Test runs\./)).not.toBeNull();
    const last = archived()[0]!.scripts.at(-1)!;
    expect(kind === 'spec' ? last.outline : JSON.stringify(last.script)).toBe(other);
  });
});

it('opens a run with its latest pictures and their own spec', async () => {
  const failed: ScriptAttempt = { ...attemptOf(EDITED, 'revision'), ok: false, script: null };
  firstRuns = [{ ...run, scripts: [attemptOf(SAVED), attemptOf(REVISED, 'revision'), failed] }];
  await openLab('lantern');
  await openRun();
  expect(specBox().value).toBe(REVISED);
  saveUnder('lamp');
  await waitFor(() => expect(scriptFile()).toBe('lamp'));
  expect(files.get('lamp.spec')).toBe(`${REVISED}\n`);
  expect(JSON.parse(files.get('lamp.script')!)).toEqual(scriptOf(REVISED));
});

it('stays with the story that was opened while another one was being saved', async () => {
  saveStory('other', false);
  await openLab('lantern');
  let finish: () => void = () => undefined;
  labApi.saveScript.mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)));
  saveUnder('lamp');
  await waitFor(() => expect(labApi.saveScript).toHaveBeenCalled());
  fireEvent.change(screen.getByRole('combobox', { name: 'Script file', hidden: true }), { target: { value: 'other' } });
  await waitFor(() => expect(scriptFile()).toBe('other'));
  finish();
  expect(await screen.findByText(/^Saved apps\/story\/scripts\/lamp/)).not.toBeNull();
  expect(scriptFile()).toBe('other');
});

it('does not open a story whose script can not be read, as its words would then be free to change', async () => {
  saveStory('other');
  await openLab('lantern');
  labApi.fetchIfThere.mockImplementation(async (name: string, kind: string) => {
    if (kind === 'narration') throw new Error('The saved files could not be read.');
    return files.get(`${name}.${kind}`) ?? null;
  });
  fireEvent.change(screen.getByRole('combobox', { name: 'Script file', hidden: true }), { target: { value: 'other' } });
  expect(await screen.findByText('The saved files could not be read.')).not.toBeNull();
  expect(scriptFile()).toBe('lantern');
});
