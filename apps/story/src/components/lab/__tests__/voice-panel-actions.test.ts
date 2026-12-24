// @vitest-environment jsdom
import type { StoryLine } from '@visual-flow/story-core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement, type ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VoicePanel } from '../VoicePanel';
import type { EndReason, RecordedSound, RecordingSession } from '../../voice/recording';
import { useSavedVoice } from '../use-saved-voice';

const recording = vi.hoisted(() => ({ openRecording: vi.fn() }));
vi.mock('../../voice/recording', async (original) => ({ ...(await original<typeof import('../../voice/recording')>()), openRecording: recording.openRecording }));
const api = vi.hoisted(() => ({ fetchVoice: vi.fn(), fetchVoiceSound: vi.fn(), saveVoiceSound: vi.fn(), transcribeVoice: vi.fn(), deleteVoice: vi.fn() }));
vi.mock('../voice-api', () => api);

const LINES: StoryLine[] = [{ beatId: 'a', text: 'Line as read.' }];
const EDITED: StoryLine[] = [{ beatId: 'a', text: 'Edited line.' }];
const wav = new Blob(['sound']);
const sound: RecordedSound = { wav, durationSeconds: 2, isSilent: false };

let ended: (reason: EndReason) => void;
let session: { [K in keyof RecordingSession]: ReturnType<typeof vi.fn> };

/** The panel with the hook that the lab gives it. */
function Panel(props: Omit<ComponentProps<typeof VoicePanel>, 'saved'>) {
  return createElement(VoicePanel, { ...props, saved: useSavedVoice(props.name, props.open) });
}
const panel = (lines: StoryLine[] | null, open = true) => createElement(Panel, { name: 'story', lines, open, onOpenChange: () => undefined });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const button = (name: string) => screen.queryByRole('button', { name });

/** Renders the panel and presses Record. */
async function startRecording() {
  const view = render(panel(LINES));
  await waitFor(() => expect(button('Record')).not.toBeNull());
  press('Record');
  await waitFor(() => expect(button('Stop')).not.toBeNull());
  return view;
}

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }));
  Object.values(api).forEach((fn) => fn.mockReset());
  api.fetchVoice.mockResolvedValue({ hasSound: false, record: null });
  api.fetchVoiceSound.mockResolvedValue(wav);
  session = { stop: vi.fn().mockResolvedValue(sound), cancel: vi.fn(), level: vi.fn(() => 0.5), elapsedSeconds: vi.fn(() => 1) };
  recording.openRecording.mockReset();
  recording.openRecording.mockImplementation(async (onEnded: typeof ended) => {
    ended = onEnded;
    return session;
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('VoicePanel while recording', () => {
  it('pauses every sound on the page first, because the microphone would hear it', async () => {
    const playing = document.body.appendChild(document.createElement('audio'));
    vi.spyOn(playing, 'paused', 'get').mockReturnValue(false);
    const pause = vi.spyOn(playing, 'pause').mockImplementation(() => undefined);
    recording.openRecording.mockImplementationOnce(async () => {
      expect(pause).toHaveBeenCalledTimes(1);
      return session;
    });
    await startRecording();
    playing.remove();
  });

  it('keeps Stop and the take when the script stops compiling', async () => {
    const view = await startRecording();
    view.rerender(panel(null));
    press('Stop');
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    expect((button('Record again') as HTMLButtonElement).disabled).toBe(true);
  });

  it('goes back to Record with a message when the recorder fails and nothing was recorded', async () => {
    session.stop.mockRejectedValue(new Error('x'));
    await startRecording();
    act(() => ended('failed'));
    expect(button('Stop')).toBeNull();
    await waitFor(() => expect(button('Record')).not.toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('The recording did not work');
  });

  it('keeps what was recorded before the recorder failed', async () => {
    await startRecording();
    act(() => ended('failed'));
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    expect(screen.getByRole('alert').textContent).toBe('The recording stopped. What was recorded so far is kept.');
  });

  it.each([
    ['disconnected', 'The microphone was disconnected. The earlier recording was kept, not the new one.'],
    ['failed', 'The recording stopped. The earlier recording was kept, not the new one.'],
  ] as const)('keeps the earlier take when a new one ends by itself: %s', async (reason, words) => {
    await startRecording();
    press('Stop');
    await waitFor(() => expect(button('Record again')).not.toBeNull());
    session.stop.mockResolvedValue({ ...sound, wav: new Blob(['fragment']) });
    press('Record again');
    await waitFor(() => expect(button('Stop')).not.toBeNull());
    act(() => ended(reason));
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    expect(screen.getByRole('alert').textContent).toBe(words);
    api.transcribeVoice.mockRejectedValue(new Error('No key.'));
    press('Transcribe');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No key.'));
    expect(api.saveVoiceSound).toHaveBeenCalledWith('story', wav, ['Line as read.']);
  });

  it('takes the new one when the earlier take is almost silent', async () => {
    session.stop.mockResolvedValue({ ...sound, isSilent: true });
    await startRecording();
    press('Stop');
    await waitFor(() => expect(button('Record again')).not.toBeNull());
    const read = new Blob(['read']);
    session.stop.mockResolvedValue({ ...sound, wav: read });
    press('Record again');
    await waitFor(() => expect(button('Stop')).not.toBeNull());
    act(() => ended('disconnected'));
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    api.transcribeVoice.mockRejectedValue(new Error('No key.'));
    press('Transcribe');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No key.'));
    expect(api.saveVoiceSound).toHaveBeenCalledWith('story', read, ['Line as read.']);
  });

  it('cancels a microphone that is allowed after the panel went away', async () => {
    let allow: (value: unknown) => void = () => undefined;
    recording.openRecording.mockReturnValue(new Promise((resolve) => (allow = resolve)));
    const view = render(panel(LINES));
    await waitFor(() => expect(button('Record')).not.toBeNull());
    press('Record');
    view.unmount();
    await act(async () => allow(session));
    expect(session.cancel).toHaveBeenCalledTimes(1);
  });
});

describe('VoicePanel when transcribing', () => {
  it('saves the lines that were read, also when the story changed since', async () => {
    const view = await startRecording();
    view.rerender(panel(EDITED));
    press('Stop');
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    api.transcribeVoice.mockRejectedValue(new Error('No key.'));
    press('Transcribe');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No key.'));
    expect(api.saveVoiceSound).toHaveBeenCalledWith('story', wav, ['Line as read.']);
  });

  it('shows why the transcription failed, not the older message of the microphone', async () => {
    await startRecording();
    act(() => ended('disconnected'));
    await waitFor(() => expect(button('Transcribe')).not.toBeNull());
    expect(screen.getByRole('alert').textContent).toContain('disconnected');
    api.transcribeVoice.mockRejectedValue(new Error('No key.'));
    press('Transcribe');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('No key.'));
  });
});

describe('VoicePanel when loading fails', () => {
  it('offers to try again, not to record over a recording that may exist', async () => {
    api.fetchVoice.mockRejectedValueOnce(new Error('Offline.'));
    render(panel(LINES));
    await waitFor(() => expect(button('Try again')).not.toBeNull());
    expect(button('Record')).toBeNull();
    press('Try again');
    await waitFor(() => expect(button('Record')).not.toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('VoicePanel Delete', () => {
  const record = { service: 's', lines: ['Line as read.'], transcript: { words: [], durationSeconds: 1 } };
  const askedFor = async (origin: { source?: 'generated'; voice?: string }): Promise<string> => {
    api.fetchVoice.mockResolvedValue({ hasSound: true, record, origin });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(panel(LINES));
    await waitFor(() => expect(button('Delete')).not.toBeNull());
    press('Delete');
    expect(api.deleteVoice).not.toHaveBeenCalled();
    const question = String(confirm.mock.calls[0]?.[0]);
    confirm.mockRestore();
    return question;
  };

  it('asks about the generated voice for a generated voice', async () => {
    expect(await askedFor({ source: 'generated', voice: 'Sulafat' })).toBe('Delete the generated voice and its words?');
  });

  it('asks about the recording for an own recording', async () => {
    expect(await askedFor({})).toBe('Delete the recording and its words?');
  });
});

