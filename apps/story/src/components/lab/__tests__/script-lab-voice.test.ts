// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { compileScript, storyLines, voiceTranscript } from '@visual-flow/story-core';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import script from '../../../../scripts/uc-voice-001.script.json';
import { ScriptLab } from '../ScriptLab';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  fetchScriptNames: async () => ['recorded', 'silent'],
  fetchScript: async () => JSON.stringify(script),
  fetchOptional: async () => null,
}));

const lines = storyLines(compileScript(script)).map((line) => line.text);
const record = { service: 'test', lines, transcript: voiceTranscript('voice-clean-read') };
const voiceSwitch = () => screen.queryByRole('button', { name: 'My voice' });

// The whole lab is rendered, which takes over 5 s on the CI machine. Waiting for the page has its own, longer limit too.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('No server in this test.')));
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  Element.prototype.scrollIntoView = () => undefined;
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  voiceApi.fetchVoice.mockImplementation(async (name: string) => (name === 'recorded' ? { hasSound: true, record } : { hasSound: false, record: null }));
  voiceApi.fetchVoiceSound.mockResolvedValue(new Blob(['sound']));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('plays the story with its recording, one sound at a time, and the next story without one', async () => {
  render(createElement(ScriptLab, { initialName: 'recorded' }));
  await waitFor(() => expect(screen.getByTestId('compile-summary')).not.toBeNull());
  expect(voiceApi.fetchVoice).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('tab', { name: 'play' }));
  await waitFor(() => expect(voiceSwitch()).not.toBeNull());
  const story = screen.getByTestId<HTMLAudioElement>('story-sound');

  const panel = document.body.appendChild(document.createElement('audio'));
  vi.spyOn(story, 'paused', 'get').mockReturnValue(false);
  const pauseStory = vi.spyOn(story, 'pause').mockImplementation(() => undefined);
  panel.dispatchEvent(new Event('play'));
  expect(pauseStory).toHaveBeenCalledTimes(1);
  story.dispatchEvent(new Event('play'));
  expect(pauseStory).toHaveBeenCalledTimes(1);
  panel.remove();

  fireEvent.click(screen.getByText(/3 · Script/));
  fireEvent.change(screen.getByRole('combobox', { name: 'Script file' }), { target: { value: 'silent' } });
  await waitFor(() => expect(voiceApi.fetchVoice).toHaveBeenLastCalledWith('silent'));
  expect(voiceSwitch()).toBeNull();
  expect(screen.queryByTestId('story-sound')).toBeNull();

  // Without a voice the Play tab says why, and leads to the recorder.
  fireEvent.click(await screen.findByRole('button', { name: 'Record my voice' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Record' }).closest('details')?.open).toBe(true));
});
