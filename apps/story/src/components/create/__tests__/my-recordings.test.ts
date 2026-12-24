// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { MyRecordings } from '../MyRecordings';
import type { RecordingsState } from '../use-recordings';
import type { VoicePlayer } from '../use-voice-player';
import { generatedOf, itemOf, ownViewOf, recordingOf, recordingsStateOf, wholes } from './recordings-state';

// Long ways of clicks take their time when all test files run at once.
vi.setConfig({ testTimeout: 30_000 });

const SCENES = [1, 2, 3].map((n): StoryboardScene => ({ id: `scene-${n}`, title: '', shows: '', speech: 'Words.' }));
const VIEW = ownViewOf([generatedOf('r1'), recordingOf('r2', { name: 'intro.mp4', originalFile: 'r2.original.mp4' }), recordingOf('r3', { source: 'microphone', name: 'Microphone', durationSeconds: 32 }), recordingOf('r4', { name: 'end.mov' })], {
  'scene-1': { own: wholes('r2'), use: 'own' },
  'scene-2': { own: wholes('r2'), use: 'own' },
  'scene-3': { generated: wholes('r1'), use: 'generated' },
}, ['r2', 'r3']);

const playerOf = (over: Partial<VoicePlayer> = {}): VoicePlayer => ({ target: null, isLoading: false, message: null, audio: { current: null }, toggle: vi.fn(), stop: vi.fn(), stopRecording: vi.fn(), ...over });
const part = (recordings: RecordingsState, view: VoiceView | null, player: VoicePlayer) => createElement(MyRecordings, { scenes: SCENES, view, recordings, player, onRecord: () => undefined, onUse: async () => undefined });
function show(over: Partial<RecordingsState> = {}, view: VoiceView | null = VIEW, player = playerOf()) {
  const recordings = recordingsStateOf(over);
  const page = render(part(recordings, view, player));
  return { recordings, player, again: (next: Partial<RecordingsState>, nextView = view) => page.rerender(part({ ...recordings, ...next }, nextView, player)) };
}
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const listOf = (name: string) => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((item) => item.textContent);
const heading = () => screen.getByRole('heading', { name: 'My recordings' });
const files = () => screen.getByLabelText<HTMLInputElement>('Sound or video files');
const openMenu = (user: ReturnType<typeof userEvent.setup>, n: number) => user.click(button(`Actions for recording ${n}`)!);
const BATCH = { sceneIds: null, recordingIds: null };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('adding files', () => {
  it('hands on what was chosen, and the same file can be chosen again', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { recordings } = show();
    const opened = vi.spyOn(files(), 'click');
    await user.click(button('Add files')!);
    expect(opened).toHaveBeenCalledOnce();
    const chosen = ['a.mp4', 'b.txt'].map((name) => new File([name], name));
    await user.upload(files(), chosen);
    expect(recordings.addFiles).toHaveBeenLastCalledWith(chosen);
    expect(files().value).toBe('');
    await user.upload(files(), chosen[0]);
    expect(recordings.addFiles).toHaveBeenLastCalledWith([chosen[0]]);
    expect(files().accept.split(',')).toEqual(expect.arrayContaining(['.mp4', '.mov', '.mp3', '.flac']));
    expect(screen.getByText(/^Sound or video, up to 15 minutes each\. Only the sound goes to Google/)).toBeTruthy();
  });

  it('shows how far each one is', () => {
    show({ batch: BATCH, items: [itemOf({ stage: 'reading', progress: 0.4 }), itemOf({ key: 2, name: 'b.mp3' }), itemOf({ key: 3, name: 'c.mp3', stage: 'finding-words' })] });
    expect(listOf('Being added')).toEqual(['intro.mp4Reading the sound · 40%', 'b.mp3Waiting', 'c.mp3Finding the words']);
  });

  it('offers another try only where there is one', async () => {
    const user = userEvent.setup();
    const { recordings } = show({ items: [itemOf({ stage: 'failed', message: 'No key.', canRetry: true }), itemOf({ key: 2, name: 'notes.pdf', stage: 'failed', message: 'This kind of file cannot be read.' })] });
    expect(screen.getAllByRole('alert').map((item) => item.textContent)).toEqual(['No key.', 'This kind of file cannot be read.']);
    expect(button('Try again: notes.pdf')).toBeNull();
    await user.click(button('Try again: intro.mp4')!);
    expect(recordings.retry).toHaveBeenCalledExactlyOnceWith(1);
    await user.click(button('Hide: notes.pdf')!);
    expect(recordings.hide).toHaveBeenCalledExactlyOnceWith(2);
  });

  it('asks before a take that is not saved is hidden', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { recordings } = show({ items: [itemOf({ name: 'Microphone', stage: 'failed', canRetry: true, sceneIds: ['scene-1'] })] });
    await user.click(button('Hide: Microphone')!);
    expect(confirm).toHaveBeenCalledWith('This recording is not saved. Throw it away?');
    expect(recordings.hide).not.toHaveBeenCalled();
    await user.click(button('Hide: Microphone')!);
    expect(recordings.hide).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('gives the focus to its heading when the button that had it is switched off or goes away', () => {
    const { again } = show();
    button('Add files')!.focus();
    again({ batch: BATCH });
    expect(document.activeElement).toBe(heading());
    again({ items: [itemOf({ stage: 'failed' })] });
    button('Hide: intro.mp4')!.focus();
    again({ items: [] });
    expect(document.activeElement).toBe(heading());
  });

  it('keeps what is on its way in sight while the voice cannot be read, and shows nothing else', () => {
    show({ items: [itemOf()], batch: BATCH }, null);
    expect(listOf('Being added')).toHaveLength(1);
    expect(button('Add files')?.disabled).toBe(true);
    cleanup();
    show({}, null);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('the question which scenes they voice', () => {
  const question = () => screen.queryByRole('group', { name: 'Which scenes this voices' });
  const ASKED = { sceneIds: null, recordingIds: ['r2'] };

  it('stands there once the page has the words, and takes the focus from the button that was switched off', () => {
    const { again } = show({ batch: { ...ASKED, recordingIds: ['r2', 'r4'] } });
    expect(question()).toBeNull();
    button('Play recording 1')!.focus();
    again({}, { ...VIEW, transcripts: { ...VIEW.transcripts, r4: { words: [], durationSeconds: 48 } } });
    expect(within(question()!).getByRole('status').textContent).toBe('Comparing with the script…');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Which scenes this voices' }));
  });

  it('does not wait for a recording that is gone', () => {
    show({ batch: { ...ASKED, recordingIds: ['r2', 'r8'] } });
    expect(question()).not.toBeNull();
  });

  it('ends with Not now, and the focus goes to the heading of the part', async () => {
    const user = userEvent.setup();
    const { recordings, again } = show({ batch: ASKED });
    await user.click(button('Not now')!);
    expect(recordings.endBatch).toHaveBeenCalledOnce();
    again({ batch: null });
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(heading());
  });
});

describe('the list', () => {
  it('has the own recordings with their number, use and length', () => {
    show();
    expect(listOf('My recordings')).toEqual(['▶1 intro.mp4Scenes 1 and 248 s⋯', '▶2 MicrophoneNot used32 s⋯', '▶3 end.movWords not known yet48 s⋯Only the sound is kept.']);
  });

  it('is not there without own recordings', () => {
    show({}, ownViewOf([generatedOf('r1')], { 'scene-1': { generated: wholes('r1'), use: 'generated' } }));
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('says what becomes of the original files', async () => {
    const user = userEvent.setup();
    const { recordings } = show({ originals: { r2: { status: 'sending' }, r3: { status: 'failed', message: 'Disk full.' } } });
    expect(screen.getByText('Keeping the original file…')).toBeTruthy();
    expect(screen.getByText('Only the sound is kept. Disk full.')).toBeTruthy();
    await user.click(button('Try again to keep the original file of recording 2')!);
    expect(recordings.retryOriginal).toHaveBeenCalledExactlyOnceWith('r3');
  });

  it('plays a recording from its start to its end', async () => {
    const user = userEvent.setup();
    const { player } = show();
    await user.click(button('Play recording 2')!);
    expect(player.toggle).toHaveBeenCalledExactlyOnceWith('recording r3', [[{ recordingId: 'r3', fromSeconds: 0, toSeconds: 32 }]]);
  });

  it('asks for the scenes of one with words, and for the words of one without', async () => {
    const user = userEvent.setup();
    const { recordings } = show();
    await openMenu(user, 1);
    await user.click(button('Choose scenes')!);
    expect(recordings.chooseScenes).toHaveBeenCalledExactlyOnceWith('r2');
    await openMenu(user, 3);
    expect(button('Choose scenes')).toBeNull();
    await user.click(button('Find the words')!);
    expect(recordings.findWords).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'r4', name: 'end.mov' }));
  });

  it('deletes only after a yes, and then the sound is silent', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const { recordings, player } = show();
    const press = async () => {
      await openMenu(user, 1);
      await user.click(button('Delete')!);
    };
    await press();
    expect(confirm).toHaveBeenCalledWith('Delete the recording "intro.mp4"? Scenes 1 and 2 lose this voice. The file on your computer stays.');
    expect([recordings.remove, player.stopRecording].map((called) => vi.mocked(called).mock.calls)).toEqual([[], []]);
    await press();
    expect(recordings.remove).toHaveBeenCalledExactlyOnceWith('r2');
    expect(player.stopRecording).toHaveBeenCalledExactlyOnceWith('r2');
  });

  it('gives the focus to the heading when the row is gone, and says why one could not be deleted', async () => {
    const user = userEvent.setup();
    const { again } = show();
    await openMenu(user, 3);
    await user.keyboard('{Escape}');
    again({ message: 'It is used elsewhere.' }, ownViewOf([recordingOf('r2')]));
    expect(document.activeElement).toBe(heading());
    expect(screen.getByRole('alert').textContent).toBe('It is used elsewhere.');
  });

  it('only plays while something is under way', async () => {
    const user = userEvent.setup();
    show({ batch: BATCH, items: [itemOf({ stage: 'failed', canRetry: true })], originals: { r3: { status: 'failed', message: 'Why.' } } });
    await openMenu(user, 1);
    const names = ['Add files', 'Try again: intro.mp4', 'Try again to keep the original file of recording 2', 'Choose scenes', 'Delete', 'Play recording 1'];
    expect(names.map((name) => button(name)?.disabled)).toEqual([true, true, true, true, true, false]);
  });
});
