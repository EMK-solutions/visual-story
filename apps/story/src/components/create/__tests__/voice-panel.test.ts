// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneVoiceRows } from '@/lib/voice-needs';
import type { StoryVoiceState } from '../use-story-voice';
import { VoicePanel } from '../VoicePanel';
import { DOC_ID } from './fake-api';
import { recordingsStateOf } from './recordings-state';
import { runOf, voiceStateOf, voiceViewOf, type FakeSceneVoice } from './voice-state';

const scene = (id: string, title: string, speech: string): StoryboardScene => ({ id, title, shows: '', speech });
const SCENES = [scene('scene-a', 'Why now', 'The time is right.'), scene('scene-b', 'The plan', 'We start in May.'), scene('scene-c', '', '')];
const FIRST: FakeSceneVoice = { text: 'The time is right.' };
const SECOND: FakeSceneVoice = { text: 'We start in May.', seconds: 27 };

const panel = (voice: StoryVoiceState) => createElement(VoicePanel, { storyboardId: DOC_ID, scenes: SCENES, rows: voice.view === null ? [] : sceneVoiceRows(SCENES, voice.view), voice, recordings: recordingsStateOf(), onSpeech: () => undefined, onClose: () => undefined });
const show = (voice: StoryVoiceState) => ({ ...render(panel(voice)), voice });
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const reader = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Read by' });
const rows = () => within(screen.getByRole('list', { name: 'Voice of the scenes' })).getAllByRole('listitem').map((item) => item.textContent);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('a voice that is out of date', () => {
  const changed = () => voiceStateOf(voiceViewOf({ 'scene-b': { ...SECOND, text: 'We start in June.' } }));

  it('shows what differs, and is kept for the words of the scene', async () => {
    const user = userEvent.setup();
    const { voice } = show(changed());
    await user.click(button('Voice out of date in scene 2')!);
    expect(screen.getByTestId('word-differences').querySelector('del')?.textContent).toContain('May');
    expect(screen.getByTestId('word-differences').querySelector('ins')?.textContent).toContain('June');
    await user.click(button('Keep this voice')!);
    expect(voice.changeScenes).toHaveBeenCalledExactlyOnceWith({ 'scene-b': { acceptedText: 'We start in May.' } });
  });

  it('gives its words back to the scene', async () => {
    const user = userEvent.setup();
    const onSpeech = vi.fn();
    const voice = changed();
    render(createElement(VoicePanel, { storyboardId: DOC_ID, scenes: SCENES, rows: sceneVoiceRows(SCENES, voice.view!), voice, recordings: recordingsStateOf(), onSpeech, onClose: () => undefined }));
    await user.click(button('Voice out of date in scene 2')!);
    await user.click(button('Go back to the voice\u2019s text') ?? button("Go back to the voice's text")!);
    expect(onSpeech).toHaveBeenCalledExactlyOnceWith('scene-b', 'We start in June.');
  });
});

describe('making the voice', () => {
  it('offers all scenes with words to a story without a voice, by the chosen reader', async () => {
    const user = userEvent.setup();
    const { voice } = show(voiceStateOf(voiceViewOf({})));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Voice' }));
    expect(screen.getByText(/^2 scenes · about \d+ s of speech · at most \$0\.01$/)).toBeTruthy();
    expect(screen.getByText('The words go to Google. With a free key it costs nothing, and Google may use the words to improve its products.')).toBeTruthy();
    expect(button('Make all again')).toBeNull();
    expect(button(/^Play/)).toBeNull();
    await user.selectOptions(reader(), 'Charon');
    expect(screen.queryByText(/read by another voice/)).toBeNull();
    await user.click(button('Generate voice')!);
    expect(voice.generate).toHaveBeenCalledExactlyOnceWith({ voice: 'Charon', sceneIds: ['scene-a', 'scene-b'], recordingsMade: 0 });
  });

  it('offers only the scene whose words changed', async () => {
    const user = userEvent.setup();
    const { voice } = show(voiceStateOf(voiceViewOf({ 'scene-a': FIRST, 'scene-b': { ...SECOND, text: 'We start in June.' } })));
    expect(rows()).toEqual(['▶1 Why nowGenerated voice21 s⋯', '▶2 The planVoice out of date27 s⋯', 'Scene 3No words yet']);
    await user.click(button('Generate voice for 1 scene')!);
    expect(voice.generate).toHaveBeenCalledExactlyOnceWith({ voice: 'Sulafat', sceneIds: ['scene-b'], recordingsMade: 2 });
  });

  it('offers all scenes again when somebody else is to read', async () => {
    const user = userEvent.setup();
    const { voice } = show(voiceStateOf(voiceViewOf({ 'scene-a': { ...FIRST, reader: 'Charon' }, 'scene-b': { ...SECOND, reader: 'Charon' } })));
    expect(reader().value).toBe('Charon');
    expect(button(/^Generate voice/)).toBeNull();
    await user.selectOptions(reader(), 'Achird');
    expect(screen.getByText('Scenes read by another voice are made again, so that the story has one speaker.')).toBeTruthy();
    await user.click(button('Generate voice')!);
    expect(voice.generate).toHaveBeenCalledExactlyOnceWith({ voice: 'Achird', sceneIds: ['scene-a', 'scene-b'], recordingsMade: 2 });
  });

  it('makes all again only after a yes', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { voice } = show(voiceStateOf(voiceViewOf({ 'scene-a': FIRST, 'scene-b': SECOND })));
    expect(screen.getByText('Every scene has its voice.')).toBeTruthy();
    expect(button(/^Generate voice/)).toBeNull();
    await user.click(button('Make all again')!);
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^Make the voice of all 2 scenes again\?/));
    expect(voice.generate).not.toHaveBeenCalled();
    await user.click(button('Make all again')!);
    expect(voice.generate).toHaveBeenCalledExactlyOnceWith({ voice: 'Sulafat', sceneIds: ['scene-a', 'scene-b'], recordingsMade: 2 });
  });

  it('leaves out a scene with an own voice', () => {
    show(voiceStateOf(voiceViewOf({ 'scene-a': {}, 'scene-b': SECOND })));
    expect(rows()[0]).toBe('▶1 Why nowMy voice, words not known yet21 s⋯');
    expect(screen.getByText('Every scene has its voice.')).toBeTruthy();
  });
});

describe('a run', () => {
  const view = voiceViewOf({ 'scene-a': FIRST });
  const locked = () => [reader().disabled, button('Generate voice for 1 scene')?.disabled, button('Make all again')?.disabled];

  it('starts with a save, everything off, and the focus on it', () => {
    const { rerender } = show(voiceStateOf(view));
    button('Generate voice for 1 scene')!.focus();
    rerender(panel(voiceStateOf(view, { isStarting: true })));
    const words = screen.getByText('Saving…');
    expect(words.closest('[tabindex="-1"]')).toBe(document.activeElement);
    expect(locked()).toEqual([true, true, true]);
    expect(button('Stop')).toBeNull();
  });

  it('says how far it is, and stops', async () => {
    const user = userEvent.setup();
    const { voice, rerender } = show(voiceStateOf(view, { run: runOf({ done: ['scene-a'], startedAt: Date.now() - 7_500 }) }));
    expect(screen.getByText('Making the voice: 1 of 2 scenes')).toBeTruthy();
    expect(screen.getByText('0:07')).toBeTruthy();
    expect(locked()).toEqual([true, true, true]);
    expect([button('Play all 21 s'), button('Play scene 1')].map((play) => play?.disabled)).toEqual([false, false]);
    await user.click(button('Stop')!);
    expect(voice.stop).toHaveBeenCalledOnce();
    rerender(panel(voiceStateOf(view, { run: runOf({ status: 'stopping' }) })));
    expect(screen.getByText('Stopping. The scenes under way are finished.')).toBeTruthy();
    expect(button('Stop')).toBeNull();
    rerender(panel(voiceStateOf(view, { run: runOf({ isWaiting: true }), runMessage: 'No connection to the app.' })));
    expect(screen.getByText(/^Google's limit is reached\./)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('No connection to the app.');
  });

  it('ends with what it made, why it ended, and the scenes that failed', () => {
    show(voiceStateOf(view, { run: runOf({ status: 'done', done: ['scene-a'], failed: [{ sceneId: 'scene-b', message: 'Too slow.' }], message: 'The key is missing.' }) }));
    expect(screen.getByText('The voice of 1 scene is ready.')).toBeTruthy();
    expect(screen.getByText('The key is missing.')).toBeTruthy();
    expect(screen.getByText('Scene 2 "The plan": Too slow.')).toBeTruthy();
    expect(locked()).toEqual([false, false, false]);
  });

  it('leaves everything off until the voice has been read after it', () => {
    show(voiceStateOf(view, { run: runOf({ status: 'done' }), isOutdated: true }));
    expect(locked()).toEqual([true, true, true]);
  });

  it('says why nothing was started', () => {
    show(voiceStateOf(view, { runMessage: 'Why.' }));
    expect(screen.getByRole('alert').textContent).toBe('Why.');
  });
});

describe('a voice that cannot be read', () => {
  it('offers another try and nothing to make', async () => {
    const user = userEvent.setup();
    const { voice } = show(voiceStateOf(null));
    expect(screen.getByRole('alert').textContent).toBe('No connection to the app.');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    await user.click(button('Try again')!);
    expect(voice.reload).toHaveBeenCalledOnce();
  });

  it('leaves the run in sight, with Stop', () => {
    show(voiceStateOf(null, { run: runOf() }));
    expect(screen.getByText('Making the voice: 0 of 2 scenes')).toBeTruthy();
    expect(button('Stop')).not.toBeNull();
  });

  it('says that it is being read', () => {
    show(voiceStateOf(null, { status: 'loading', loadMessage: null }));
    expect(screen.getByText('Loading the voice…')).toBeTruthy();
    expect(button('Try again')).toBeNull();
  });
});
