// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { compileScript, storyLines, voiceTranscript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import script from '../../../../scripts/uc-voice-001.script.json';
import { ScriptLab } from '../ScriptLab';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), saveVoiceLines: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  fetchScriptNames: async () => ['recorded'],
  fetchScript: async () => JSON.stringify(script),
  fetchOptional: async () => null,
}));

const NOW = storyLines(compileScript(script)).map((line) => line.text);
const spoken = NOW.filter((line) => line !== '');
/** The story was recorded with another third line, so its words of now were never said. */
const READ = NOW.map((line) => (line === spoken[2] ? 'Bananas grow on tall green plants.' : line));
const record = { service: 'test', lines: READ, transcript: voiceTranscript('voice-clean-read') };
const voiceSwitch = () => screen.queryByRole('button', { name: 'My voice' });
const notice = () => document.querySelector<HTMLElement>('[data-kind]');

// The whole lab is rendered, which takes about 5 s on the CI machine. Waiting for the page has its own, longer limit too.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(async () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('No server in this test.')));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  Object.values(voiceApi).forEach((fn) => fn.mockReset());
  voiceApi.fetchVoice.mockResolvedValue({ hasSound: true, record });
  voiceApi.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
  voiceApi.saveVoiceLines.mockImplementation(async (_name: string, lines: string[]) => ({ ...record, lines }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function showChangedStory() {
  render(createElement(ScriptLab, { initialName: 'recorded' }));
  await waitFor(() => expect(screen.getByTestId('compile-summary')).not.toBeNull());
  fireEvent.click(screen.getByRole('tab', { name: 'play' }));
  await waitFor(() => expect(notice()?.textContent).toContain('Line 3 changed since the recording'));
}
const matchAgain = () => within(notice()!).getByRole<HTMLButtonElement>('button', { name: 'Match again' });

describe('Match again', () => {
  it('sends the lines of now; the voice plays and the notice goes', async () => {
    await showChangedStory();
    expect(voiceSwitch()).toBeNull();
    expect(within(notice()!).getByRole('button', { name: 'Open 4 · Voice' })).not.toBeNull();
    fireEvent.click(matchAgain());
    expect(matchAgain().disabled).toBe(true);
    await waitFor(() => expect(voiceSwitch()).not.toBeNull());
    expect(voiceApi.saveVoiceLines).toHaveBeenCalledWith('recorded', NOW);
    expect(notice()).toBeNull();
  });

  it('shows why it did not work, and stays', async () => {
    voiceApi.saveVoiceLines.mockRejectedValue(new Error('The lines could not be saved.'));
    await showChangedStory();
    fireEvent.click(matchAgain());
    await waitFor(() => expect(within(notice()!).getByRole('alert').textContent).toBe('The lines could not be saved.'));
    expect(notice()?.textContent).toContain('Line 3 changed');
    expect(matchAgain().disabled).toBe(false);
    expect(voiceSwitch()).toBeNull();
  });

  it('plays the voice also when a line of now was never said, and names that line', async () => {
    const words = record.transcript.words;
    const from = spoken.slice(0, 2).join(' ').split(/\s+/).length;
    const without = { ...record.transcript, words: [...words.slice(0, from), ...words.slice(from + spoken[2].split(/\s+/).length)] };
    voiceApi.saveVoiceLines.mockImplementation(async (_name: string, lines: string[]) => ({ ...record, transcript: without, lines }));
    await showChangedStory();
    fireEvent.click(matchAgain());
    await waitFor(() => expect(notice()?.dataset.kind).toBe('info'));
    expect(notice()?.textContent).toContain('Not heard in the recording: 3 · ');
    expect(within(notice()!).queryByRole('button')).toBeNull();
    expect(voiceSwitch()).not.toBeNull();
  });
});
