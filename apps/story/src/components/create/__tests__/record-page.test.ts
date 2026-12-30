// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UnpreparedRecordingError, type RecordedSound } from '@/components/voice/recording';
import { DEFAULT_STORY_FORMAT } from '@/lib/story-format';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { ScenesStep } from '../ScenesStep';
import { useRecordings, type RecordingsState } from '../use-recordings';
import { useScriptPlace } from '../use-script-place';
import type { StoryVoiceState } from '../use-story-voice';
import { DOC_ID, fakeApi, jsonResponse } from './fake-api';
import { itemOf } from './recordings-state';
import { voiceStateOf, voiceViewOf } from './voice-state';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const recorder = vi.hoisted(() => ({ openRecording: vi.fn(), prepareRecording: vi.fn() }));
vi.mock('@/components/voice/recording', async (original) => ({ ...(await original<typeof import('@/components/voice/recording')>()), ...recorder }));

const scene = (id: string, title: string, speech: string): StoryboardScene => ({ id, title, shows: '', speech });
const SCENES = [scene('scene-a', 'Why now', 'The time is right.'), scene('scene-b', 'The plan', 'We start in May.\nThen we grow.'), scene('scene-c', 'Empty', ''), scene('scene-d', 'Costs', 'It is cheap.')];
const SOUND: RecordedSound = { wav: new Blob(['wav']), durationSeconds: 12, isSilent: false };
const SAVE = `/api/storyboards/${DOC_ID}/voice/recordings`;

let latest: RecordingsState;
function Harness({ scenes, voice, over }: { scenes: StoryboardScene[]; voice: StoryVoiceState; over: Partial<RecordingsState> }) {
  const place = useScriptPlace();
  latest = { ...useRecordings({ storyboardId: DOC_ID, refresh: async () => undefined }), ...over };
  return createElement(ScenesStep, { scenes, update: () => undefined, format: DEFAULT_STORY_FORMAT, name: 'Q3', rename: () => undefined, place, storyboardId: DOC_ID, voice, recordings: latest });
}

const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const select = (name: string) => screen.getByRole<HTMLSelectElement>('combobox', { name });
const shown = () => ['Why now', 'The plan', 'Empty', 'Costs'].filter((title, index) => screen.queryByRole('region', { name: `${[1, 2, 3, 4][index]} ${title}` }) !== null);
const regions = () => screen.queryAllByRole('region').map((region) => region.getAttribute('aria-label'));
const heading = (name: string) => screen.queryByRole('heading', { name });

/** Opens the Voice panel and its page to record. */
async function show({ scenes = SCENES, own = {}, over = {} }: { scenes?: StoryboardScene[]; own?: Parameters<typeof voiceViewOf>[0]; over?: Partial<RecordingsState> } = {}) {
  const user = userEvent.setup();
  const api = fakeApi({ [`POST ${SAVE}`]: () => jsonResponse({ recordingId: 'r1' }, 201), [`POST ${SAVE}/r1/transcribe`]: () => jsonResponse({ transcript: { words: [], durationSeconds: 1 } }) });
  const page = render(createElement(Harness, { scenes, voice: voiceStateOf(voiceViewOf(own)), over }));
  await user.click(button(/^Voice/)!);
  const again = (next: Partial<RecordingsState>, moved = scenes) => page.rerender(createElement(Harness, { scenes: moved, voice: voiceStateOf(voiceViewOf(own)), over: next }));
  return { user, api, again };
}
type User = ReturnType<typeof userEvent.setup>;

/** The microphone gives this; `clock`: the time and the loudness it says. */
function microphone(sound: RecordedSound | Error = SOUND) {
  const clock = { seconds: 0, level: 0.5 };
  const session = { stop: vi.fn(() => (sound instanceof Error ? Promise.reject(sound) : Promise.resolve(sound))), cancel: vi.fn(), level: () => clock.level, elapsedSeconds: () => clock.seconds };
  recorder.openRecording.mockResolvedValue(session);
  return { clock, session };
}
const pressRecord = async (user: User) => user.click(button('Record')!);
const recordTake = async (user: User) => {
  await pressRecord(user);
  await pressRecord(user);
  await user.click(await screen.findByRole('button', { name: 'Stop' }));
  await screen.findByRole('button', { name: 'Throw away' });
};

beforeEach(() => {
  recorder.openRecording.mockReset();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  URL.createObjectURL = () => 'blob:take';
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('what is read', () => {
  it('are the scenes with words from the first without the own voice, a line per segment', async () => {
    const { user } = await show({ own: { 'scene-a': {} } });
    await pressRecord(user);
    expect(document.activeElement).toBe(heading('Record'));
    expect(shown()).toEqual(['The plan', 'Costs']);
    expect([select('From').value, select('to').value]).toEqual(['scene-b', 'scene-d']);
    expect([...select('From').options].map(({ text }) => text)).toEqual(['1 Why now', '2 The plan', '4 Costs']);
    expect(['We start in May.', 'Then we grow.'].map((line) => screen.getByText(line).tagName)).toEqual(['P', 'P']);
    expect(screen.getByText(/^about \d+ s to read$/)).toBeTruthy();
    await user.selectOptions(select('From'), 'scene-a');
    await user.selectOptions(select('to'), 'scene-a');
    expect(shown()).toEqual(['Why now']);
  });

  it('stays the same while it is recorded', async () => {
    microphone();
    const { user } = await show();
    await pressRecord(user);
    await user.selectOptions(select('to'), 'scene-b');
    await pressRecord(user);
    await screen.findByRole('button', { name: 'Stop' });
    expect([select('From').disabled, select('to').disabled]).toEqual([true, true]);
    expect(shown()).toEqual(['Why now', 'The plan']);
    expect(latest.recordedScenes).toEqual(['scene-a', 'scene-b']);
  });

  it('has the scenes between both ends when one is moved past the other', async () => {
    const { user, again } = await show();
    await pressRecord(user);
    await user.selectOptions(select('From'), 'scene-b');
    await user.selectOptions(select('to'), 'scene-d');
    again({}, [SCENES[0], SCENES[3], SCENES[1], SCENES[2]]);
    expect([select('From').value, select('to').value]).toEqual(['scene-d', 'scene-b']);
    expect(regions()).toEqual(['2 Costs', '3 The plan']);
  });

  it('are the same scenes while it is recorded, wherever they are moved', async () => {
    microphone();
    const { user, again } = await show();
    await pressRecord(user);
    await user.selectOptions(select('to'), 'scene-b');
    await pressRecord(user);
    await screen.findByRole('button', { name: 'Stop' });
    again({}, [SCENES[1], SCENES[3], SCENES[0], SCENES[2]]);
    expect(regions()).toEqual(['3 Why now', '1 The plan']);
  });

  it('is too long for one recording: a hint, not a lock', async () => {
    const { user } = await show({ scenes: [scene('scene-a', 'Why now', 'word '.repeat(2_400))] });
    await pressRecord(user);
    expect(screen.getByText('A recording ends at 15 minutes. Choose fewer scenes.')).toBeTruthy();
    expect(button('Record')?.disabled).toBe(false);
  });

  it('is nothing without words', async () => {
    const { user } = await show({ scenes: [SCENES[2]] });
    await pressRecord(user);
    expect(screen.getByText('No scene has words yet.')).toBeTruthy();
    expect(button('Record')).toBeNull();
  });
});

describe('the microphone', () => {
  it('is asked for, which can be taken back', async () => {
    recorder.openRecording.mockReturnValue(new Promise(() => undefined));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    expect(screen.getByText('Allow the microphone in the browser.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Recorder' }));
    await user.click(button('Cancel')!);
    expect(button('Record')).not.toBeNull();
    expect(latest.hasUnsaved).toBe(false);
  });

  it.each([
    ['NotAllowedError', /^The browser may not use the microphone\./],
    ['NotFoundError', /^No microphone was found\./],
    ['NotReadableError', /^The microphone is used by another program/],
  ])('says why it does not work: %s', async (name, words) => {
    recorder.openRecording.mockRejectedValue(Object.assign(new Error('x'), { name }));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    expect(button('Record')).not.toBeNull();
    await user.click(button('Back')!);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('pauses what is playing, and shows its time, its level and the end', async () => {
    const { clock } = microphone();
    const { user } = await show();
    await pressRecord(user);
    const other = document.body.appendChild(document.createElement('audio'));
    vi.spyOn(other, 'paused', 'get').mockReturnValue(false);
    const paused = vi.spyOn(other, 'pause');
    await pressRecord(user);
    other.remove();
    expect(paused).toHaveBeenCalledOnce();
    clock.seconds = 875.2;
    expect(await screen.findByText('14:35 / 15:00')).toBeTruthy();
    expect(screen.getByText('25 seconds left')).toBeTruthy();
    expect(screen.getByText('30 seconds left').getAttribute('role')).toBe('status');
  });
});

describe('the recording', () => {
  it('is heard first, then used once with its scenes, and the panel shows it', async () => {
    microphone();
    const { user, api } = await show();
    await recordTake(user);
    expect(screen.getByLabelText('Your recording').getAttribute('src')).toBe('blob:take');
    expect(latest.take?.sceneIds).toEqual(['scene-a', 'scene-b', 'scene-d']);
    expect(api.calls).toEqual([]);
    await user.click(button('Use this recording')!);
    expect(document.activeElement).toBe(heading('Voice'));
    await vi.waitFor(() => expect(latest.batch).toEqual({ sceneIds: ['scene-a', 'scene-b', 'scene-d'], recordingIds: ['r1'] }), { timeout: 5_000 });
    expect(api.calls.filter(({ path }) => path === SAVE)).toHaveLength(1);
  });

  it('that is almost silent cannot be used', async () => {
    microphone({ ...SOUND, isSilent: true });
    const { user } = await show();
    await recordTake(user);
    expect(screen.getByText('The recording is almost silent. Check the microphone and record again.')).toBeTruthy();
    expect(button('Use this recording')?.disabled).toBe(true);
  });

  it('waits while other recordings are added', async () => {
    microphone();
    const { user, again } = await show();
    await recordTake(user);
    again({ batch: { sceneIds: null, recordingIds: null }, items: [itemOf()] });
    expect(screen.getByText('Finish adding the other recordings first.')).toBeTruthy();
    expect(button('Use this recording')?.disabled).toBe(true);
  });

  it('stays beside a new one for the same scenes until both are thrown away', async () => {
    const { session } = microphone();
    const { user } = await show();
    await pressRecord(user);
    await user.selectOptions(select('to'), 'scene-a');
    await pressRecord(user);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    await user.click(await screen.findByRole('button', { name: 'Record again' }));
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(session.stop).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Throw one of the two recordings away to record again.')).toBeTruthy();
    expect(button('Record again')?.disabled).toBe(true);
    await user.click(await screen.findByRole('button', { name: 'Back to the earlier recording' }));
    await user.click(button('Back to the new recording')!);
    expect(button('Back to the earlier recording')).not.toBeNull();
    // A double click throws only one away.
    await user.dblClick(button('Throw away')!);
    expect([latest.take, latest.otherTake, button(/^Back to the/)]).toEqual([expect.anything(), null, null]);
    expect(button('Record again')?.disabled).toBe(false);
    // Nor does Enter that is still held.
    expect(fireEvent.keyDown(button('Throw away')!, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(button('Throw away')!, { key: 'Enter' })).toBe(true);
    await user.click(button('Throw away')!);
    expect(latest).toMatchObject({ take: null, hasUnsaved: false, recordedScenes: ['scene-a'] });
    expect(button('Record')).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('group', { name: 'Recorder' }));
  });

  it('is shown with the reason when the new one is almost silent, and the sounds that are dropped are freed', async () => {
    const urls = new Map<unknown, string>();
    const freed: string[] = [];
    URL.createObjectURL = (blob) => urls.set(blob, `blob:${urls.size}`).get(blob)!;
    URL.revokeObjectURL = (url) => void freed.push(url);
    microphone();
    const { user } = await show();
    await recordTake(user);
    const silent = { ...SOUND, wav: new Blob(['hush']), isSilent: true };
    microphone(silent);
    await user.click(button('Record again')!);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The new recording is almost silent, so the earlier one is shown first.');
    expect(screen.getByLabelText('Your recording').getAttribute('src')).toBe(urls.get(SOUND.wav));
    await user.click(button('Back to the new recording')!);
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(button('Throw away')!);
    expect(freed.at(-1)).toBe(urls.get(silent.wav));
    expect(button('Use this recording')?.disabled).toBe(false);
  });

  it('is there again when *Record again* is cancelled or finds no microphone', async () => {
    microphone();
    const { user } = await show();
    await recordTake(user);
    recorder.openRecording.mockReturnValue(new Promise(() => undefined));
    await user.click(button('Record again')!);
    expect(button('Use this recording')).toBeNull();
    await user.click(button('Cancel')!);
    expect(button('Use this recording')).not.toBeNull();
    recorder.openRecording.mockRejectedValue(Object.assign(new Error('x'), { name: 'NotReadableError' }));
    await user.click(button('Record again')!);
    expect((await screen.findByRole('alert')).textContent).toMatch(/^The microphone is used/);
    expect(button('Use this recording')).not.toBeNull();
    expect(await screen.findByLabelText('Your recording')).toBeTruthy();
  });

  it('that cannot be prepared can be tried again or saved as a file, also after going elsewhere', async () => {
    microphone(new UnpreparedRecordingError(new Blob(['file'], { type: 'audio/mp4' }), new Error('x')));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    expect((await screen.findByRole('alert')).textContent).toBe('The recording could not be prepared. Its file is kept.');
    expect(button('Record')).toBeNull();
    await user.click(button('Back')!);
    const link = button('Voice · recording not saved')!;
    await user.click(link);
    await user.click(link);
    const file = screen.getByRole('link', { name: 'Save the file' });
    expect([file.getAttribute('href'), file.getAttribute('download')]).toEqual(['blob:take', 'My recording.m4a']);
    expect(shown()).toEqual(['Why now', 'The plan', 'Costs']);
    recorder.prepareRecording.mockResolvedValue(SOUND);
    await user.click(button('Try again')!);
    expect(await screen.findByRole('button', { name: 'Use this recording' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Save the file' })).toBeNull();
    expect(latest.take?.sceneIds).toEqual(['scene-a', 'scene-b', 'scene-d']);
  });

  it('that cannot be prepared stays beside the next one until it is thrown away', async () => {
    microphone(new UnpreparedRecordingError(new Blob(['file']), new Error('x')));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    await screen.findByRole('button', { name: 'Record again' });
    microphone(new UnpreparedRecordingError(new Blob(['newer']), new Error('x')));
    await user.click(button('Record again')!);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    await vi.waitFor(() => expect(screen.getAllByRole('link', { name: 'Save the file' })).toHaveLength(2), { timeout: 5_000 });
    expect(screen.getAllByRole('button', { name: 'Record again' })).toHaveLength(1);
    await user.dblClick(screen.getAllByRole('button', { name: 'Throw the file away' })[0]);
    await user.click(button('Throw the file away')!);
    expect(latest.hasUnsaved).toBe(false);
    expect(button('Record')).not.toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('that cannot be prepared cannot be tried again beside two others', async () => {
    const file = new Blob(['file']);
    const { user, again } = await show();
    await pressRecord(user);
    const over = { take: { sound: SOUND, sceneIds: ['scene-a'] }, otherTake: 'earlier' as const, unprepared: [file] };
    again(over);
    expect(button('Try again')?.disabled).toBe(true);
    expect(screen.getByText('Throw one of the two recordings away to try again.')).toBeTruthy();
    again({ ...over, otherTake: null });
    expect(button('Try again')?.disabled).toBe(false);
    expect(fireEvent.keyDown(button('Throw the file away')!, { key: 'Enter', repeat: true })).toBe(false);
  });

  it('that cannot be prepared blocks the next one until its file is saved or thrown away', async () => {
    microphone(new UnpreparedRecordingError(new Blob(['file']), new Error('x')));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    await user.click(await screen.findByRole('button', { name: 'Stop' }));
    const words = 'To record something else, save this file or throw it away first.';
    expect(await screen.findByText(words)).toBeTruthy();
    expect([button('Record'), select('From').disabled]).toEqual([null, true]);
    await user.click(screen.getByRole('link', { name: 'Save the file' }));
    expect(screen.queryByText(words)).toBeNull();
    expect(latest.hasUnsaved).toBe(false);
    expect([button('Record') === null, select('From').disabled, button('Record again')]).toEqual([false, false, null]);
    expect(screen.getByRole('link', { name: 'Save the file' })).toBeTruthy();
    expect(button('Try again')).not.toBeNull();
  });

  it('says that it ended at the limit', async () => {
    const { clock } = microphone({ ...SOUND, durationSeconds: 899.8 });
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    clock.seconds = 900;
    expect(await screen.findByText('It stopped at 15 minutes.')).toBeTruthy();
  });
});

describe('going elsewhere while the microphone is on', () => {
  it.each([
    ['Back', () => button('Back')],
    ['a scene', () => button(/Costs/)],
  ])('keeps the recording: %s', async (_way, target) => {
    const { session } = microphone();
    const { user } = await show();
    await pressRecord(user);
    await user.selectOptions(select('to'), 'scene-b');
    await pressRecord(user);
    await screen.findByRole('button', { name: 'Stop' });
    await user.click(target()!);
    expect(session.stop).toHaveBeenCalledOnce();
    const link = await screen.findByRole('button', { name: 'Voice · recording not saved' });
    expect(heading('Record')).toBeNull();
    // The panel is open after *Back*: closed and opened again.
    if (link.getAttribute('aria-expanded') === 'true') await user.click(link);
    await user.click(link);
    expect(heading('Record')).not.toBeNull();
    expect(shown()).toEqual(['Why now', 'The plan']);
    expect(button('Use this recording')?.disabled).toBe(false);
  });

  it('says it in the panel when the recording could not be prepared', async () => {
    microphone(new Error('x'));
    const { user } = await show();
    await pressRecord(user);
    await pressRecord(user);
    await screen.findByRole('button', { name: 'Stop' });
    await user.click(button('Back')!);
    expect((await screen.findByRole('alert')).textContent).toBe('The recording did not work. Press Record again.');
    expect(heading('My recordings')).not.toBeNull();
  });
});
