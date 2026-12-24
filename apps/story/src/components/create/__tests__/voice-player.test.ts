// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneVoiceRows } from '@/lib/voice-needs';
import { VoicePanel } from '../VoicePanel';
import { DOC_ID, fakeApi, jsonResponse, type FakeRoute } from './fake-api';
import { recordingsStateOf } from './recordings-state';
import { voiceStateOf, voiceViewOf } from './voice-state';

const JOINED = `POST /api/storyboards/${DOC_ID}/voice/joined`;
const scene = (id: string): StoryboardScene => ({ id, title: '', shows: '', speech: 'Some words.' });
/** Scene 2 has no voice; scene 3 is in two pieces. In the script, scene 3 stands before scene 1. */
const SCENES = ['scene-c', 'scene-b', 'scene-a'].map(scene);
const VIEW = voiceViewOf({ 'scene-a': { text: 'Some words.', seconds: 21 }, 'scene-c': { text: 'Some words.', seconds: 10, pieces: 2 } });

const wav = (): Response => new Response(new Uint8Array([1]));
const button = (name: string) => screen.queryByRole('button', { name });
const rest = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const press = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await rest();
};
const sound = () => screen.getByTestId<HTMLAudioElement>('voice-sound');
const runsOf = (body: unknown) => (body as { runs: { recordingId: string }[] }).runs.map(({ recordingId }) => recordingId);

function show(route: FakeRoute = wav, view = VIEW) {
  const api = fakeApi({ [JOINED]: route });
  const page = render(createElement(VoicePanel, { storyboardId: DOC_ID, scenes: SCENES, rows: sceneVoiceRows(SCENES, view), voice: voiceStateOf(view), recordings: recordingsStateOf(), onSpeech: () => undefined, onClose: () => undefined }));
  return { ...page, api };
}

let revoked: string[] = [];
beforeEach(() => {
  revoked = [];
  let urls = 0;
  Object.assign(URL, { createObjectURL: () => `blob:${(urls += 1)}`, revokeObjectURL: (url: string) => void revoked.push(url) });
  const playing = new WeakSet<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return !playing.has(this);
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    playing.add(this);
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    playing.delete(this);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('playing the voice in the panel', () => {
  it('asks for the runs of one scene only, two for a scene in two pieces', async () => {
    const { api } = show();
    expect(button('Play scene 2')).toBeNull();
    await press('Play scene 3');
    expect(runsOf(api.calls[0].body)).toEqual(['r1']);
    expect([sound().src, sound().paused]).toEqual(['blob:1', false]);
    expect(button('Stop scene 3')).not.toBeNull();
    await press('Play scene 1');
    expect(runsOf(api.calls[1].body)).toEqual(['r2', 'r3']);
    expect(button('Play scene 3')).not.toBeNull();
    expect(revoked).toEqual(['blob:1']);
  });

  it('plays a recording from its start to its end, until a scene is played', async () => {
    const own = { id: 'r4', source: 'sound-file' as const, name: 'intro.mp3', durationSeconds: 12.5 };
    const { api } = show(wav, { ...VIEW, voice: { ...VIEW.voice, recordings: [...VIEW.voice.recordings, own], recordingsMade: 4 } });
    await press('Play recording 1');
    expect(api.calls[0].body).toEqual({ runs: [{ recordingId: 'r4', fromSeconds: 0, toSeconds: 12.5, startSeconds: 0 }], durationSeconds: 12.5 });
    expect([sound().paused, button('Stop recording 1') !== null]).toEqual([false, true]);
    await press('Play scene 1');
    expect([button('Play recording 1') !== null, button('Stop scene 1') !== null]).toEqual([true, true]);
    expect(revoked).toEqual(['blob:1']);
  });

  it('plays all in the order of the script and passes over a scene without a voice', async () => {
    const { api } = show();
    await press('Play all 42 s');
    expect(api.calls[0].body).toMatchObject({ durationSeconds: 42 });
    expect(runsOf(api.calls[0].body)).toEqual(['r2', 'r3', 'r1']);
    expect(screen.getByRole('button', { name: 'Stop playing' }).textContent).toContain('Stop');
  });

  it('stops at a second press', async () => {
    show();
    await press('Play scene 1');
    await press('Stop scene 1');
    expect(sound().paused).toBe(true);
    expect(button('Play scene 1')).not.toBeNull();
    expect(revoked).toEqual(['blob:1']);
  });

  it('drops the late answer of a sound that another one replaced', async () => {
    const answers: ((response: Response) => void)[] = [];
    const { api } = show(() => new Promise((resolve) => answers.push(resolve)));
    await press('Play scene 1');
    expect(screen.getByText('Loading the sound…')).toBeTruthy();
    await press('Play scene 3');
    expect(api.calls[0].init?.signal?.aborted).toBe(true);
    answers[0](wav());
    await rest();
    expect(sound().paused).toBe(true);
    expect(button('Stop scene 3')).not.toBeNull();
    answers[1](wav());
    await rest();
    expect([sound().src, sound().paused]).toEqual(['blob:1', false]);
    expect(screen.queryByText('Loading the sound…')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says nothing when a sound is stopped while it loads', async () => {
    show((init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))));
    await press('Play all 42 s');
    await press('Stop playing');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Play all 42 s')).not.toBeNull();
  });

  it('is silent when a recording that a playing scene uses is deleted, and goes on when another one is', async () => {
    const recordings = ['r4', 'r5'].map((id) => ({ id, source: 'sound-file' as const, name: `${id}.mp3`, durationSeconds: 5 }));
    const scenes = { ...VIEW.voice.scenes, 'scene-a': { own: [{ recordingId: 'r4', fromSeconds: 0, toSeconds: 5 }], use: 'own' as const } };
    show(wav, { ...VIEW, voice: { ...VIEW.voice, recordings: [...VIEW.voice.recordings, ...recordings], recordingsMade: 5, scenes } });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const remove = async (n: number) => {
      await press(`Actions for recording ${n}`);
      await press('Delete');
    };
    await press('Play scene 3');
    await remove(2);
    expect(sound().paused).toBe(false);
    await remove(1);
    expect(sound().paused).toBe(true);
    expect(button('Play scene 3')).not.toBeNull();
  });

  it('is ready to play again at the end of the sound', async () => {
    show();
    await press('Play scene 1');
    act(() => void sound().dispatchEvent(new Event('ended')));
    expect(button('Play scene 1')).not.toBeNull();
    expect(revoked).toEqual(['blob:1']);
  });

  it('says why nothing is heard, and tries again at the next press', async () => {
    let isGone = true;
    show(() => (isGone ? jsonResponse({ error: 'A recording of this sound is not there.' }, 404) : wav()));
    await press('Play scene 1');
    expect(screen.getByRole('alert').textContent).toBe('A recording of this sound is not there.');
    isGone = false;
    vi.mocked(HTMLMediaElement.prototype.play).mockImplementationOnce(() => Promise.reject(new DOMException('No', 'NotAllowedError')));
    await press('Play scene 1');
    expect(screen.getByRole('alert').textContent).toBe('The voice could not be played.');
    await press('Play scene 1');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sound().paused).toBe(false);
    act(() => void sound().dispatchEvent(new Event('error')));
    expect(screen.getByRole('alert').textContent).toBe('The voice could not be played.');
  });

  it('is silent after the panel closes, also when the sound was still on its way', async () => {
    const first = show();
    await press('Play scene 1');
    const element = sound();
    first.unmount();
    expect(element.paused).toBe(true);
    expect(revoked).toEqual(['blob:1']);
    const second = show(() => new Promise(() => undefined));
    await press('Play scene 1');
    second.unmount();
    expect(second.api.calls[0].init?.signal?.aborted).toBe(true);
  });
});
