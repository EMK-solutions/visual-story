// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import script from '../../../../scripts/uc-voice-001.script.json';
import { ScriptLab } from '../ScriptLab';

const voiceApi = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn(), speakScript: vi.fn() }));
vi.mock('../voice-api', () => voiceApi);
vi.mock('../lab-api', async (original) => ({
  ...(await original<typeof import('../lab-api')>()),
  fetchScriptNames: async (kind = 'script') => (kind === 'narration' ? ['my-script'] : ['story']),
  fetchScript: async (_name: string, kind = 'script') => (kind === 'narration' ? 'Saved words here.' : JSON.stringify(script)),
  fetchOptional: async () => null,
}));

// The whole lab is rendered, which takes over 5 s on the CI machine.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 5_000 });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('No server in this test.')));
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
