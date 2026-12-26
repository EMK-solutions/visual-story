// @vitest-environment jsdom
import { act, cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_DRAFT, type SceneDraft } from '@/lib/scene-draft';
import { withRecordingOrder, type VoiceView } from '@/lib/story-voice';
import { DraftPage } from '../DraftPage';
import type { RecordingsState } from '../use-recordings';
import type { StoryVoiceState } from '../use-story-voice';
import { DOC_ID } from './fake-api';
import { itemOf, recordingOf, recordingsStateOf } from './recordings-state';
import { partOf, saidView, SPEECHES, SPOKEN_SCENES } from './spoken-scenes';
import { voiceStateOf } from './voice-state';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const SAID = saidView({ r1: SPEECHES[0], r2: SPEECHES[1], r3: 'um uh', r4: SPEECHES[2] }, {
  'scene-1': { own: [partOf('r1', 0, 2)], use: 'own' },
  'scene-2': { own: [partOf('r1', 0, 2)], generated: [partOf('r9', 0, 5)], use: 'generated' },
  'scene-3': { own: [partOf('r4', 0, 2)], generated: [partOf('r9', 0, 5)], use: 'generated' },
});
/** r1 in a scene, r2 free, r3 only sounds, r4 kept by a scene, r5 without words. */
const VIEW: VoiceView = { ...SAID, voice: { ...SAID.voice, recordings: [...SAID.voice.recordings, recordingOf('r5')] } };
const NOTHING = saidView({});

let latest: SceneDraft;
function Harness({ view, voice, recordings }: { view: VoiceView | null; voice: Partial<StoryVoiceState>; recordings: RecordingsState }) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [now, setNow] = useState(view);
  latest = draft;
  const orderRecordings = vi.fn(async (order: readonly string[]) => setNow((before) => before && { ...before, voice: withRecordingOrder(before.voice, order) }));
  const state = voiceStateOf(now, { orderRecordings, ...voice });
  return createElement(DraftPage, { storyboardId: DOC_ID, scenes: SPOKEN_SCENES, voice: state, recordings, onClose: () => undefined, onMade: () => undefined, sceneDraft: { draft, change: setDraft, isMaking: false, message: null, notKept: null, make: async () => null } });
}
function show({ view = VIEW, voice = {}, over = {} }: { view?: VoiceView | null; voice?: Partial<StoryVoiceState>; over?: Partial<RecordingsState> } = {}) {
  const recordings = recordingsStateOf(over);
  const page = render(createElement(Harness, { view, voice, recordings }));
  return { user: userEvent.setup(), recordings, again: (next: Partial<RecordingsState>) => page.rerender(createElement(Harness, { view, voice, recordings: { ...recordings, ...next } })) };
}
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const rows = () => within(screen.getByRole('list', { name: 'Recordings to use' })).getAllByRole('listitem');
const ticks = () => rows().map((row) => within(row).getByRole<HTMLInputElement>('checkbox'));
const heading = () => screen.getByRole('heading', { name: 'Scenes from recordings' });

beforeEach(() => vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the recordings of the page', () => {
  it('are asked for when there is none', () => {
    show({ view: NOTHING });
    expect(document.activeElement).toBe(heading());
    expect(screen.getByText('Record, or add sound and video files. Their words become the script.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('are ticked at the start when no scene has them, and only with words', () => {
    show();
    expect(rows().map((row) => row.textContent)).toEqual([
      '▶1 r1.mp4Scene 12 s↓⋯Only the sound is kept.',
      '▶2 r2.mp42 s↑↓⋯Only the sound is kept.',
      '▶3 r3.mp4No words in it1 s↑↓⋯Only the sound is kept.',
      '▶4 r4.mp4Kept by scene 33 s↑↓⋯Only the sound is kept.',
      '▶5 r5.mp4Words not known yet48 s↑⋯Only the sound is kept.',
    ]);
    expect(ticks().map(({ checked, disabled }) => [checked, disabled])).toEqual([[false, false], [true, false], [false, true], [false, false], [false, true]]);
  });

  it('are used as the author ticks them', async () => {
    const { user } = show();
    await user.click(ticks()[0]);
    expect(latest.ticks).toEqual({ r1: true });
    expect(ticks()[0].checked).toBe(true);
    await user.click(ticks()[0]);
    await user.click(ticks()[1]);
    expect(latest.ticks).toEqual({ r1: false, r2: false });
    expect(screen.getByText('Tick the recordings to make scenes from.')).toBeTruthy();
  });

  it('move up and down, and the focus stays on the row', async () => {
    const { user } = show();
    const names = () => rows().map((row) => /r\d/.exec(row.textContent ?? '')?.[0]);
    expect(button('Move recording 1 up')).toBeNull();
    await user.click(button('Move recording 2 up')!);
    expect(names()).toEqual(['r2', 'r1', 'r3', 'r4', 'r5']);
    expect(document.activeElement).toBe(button('Move recording 1 down'));
    await user.keyboard('{Enter}');
    expect(names()).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    expect(document.activeElement).toBe(button('Move recording 2 down'));
  });

  it('say why a move failed', async () => {
    const orderRecordings = vi.fn(async () => Promise.reject(new Error('No connection to the app.')));
    const { user } = show({ voice: { orderRecordings } });
    await user.click(button('Move recording 2 down')!);
    expect(orderRecordings).toHaveBeenCalledExactlyOnceWith(['r1', 'r3', 'r2', 'r4', 'r5']);
    expect((await screen.findByRole('alert')).textContent).toBe('No connection to the app.');
    await waitFor(() => expect(document.activeElement).toBe(button('Move recording 2 down')));
  });

  it('have a menu to find the words and to delete, and no scenes to choose', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { user, recordings } = show();
    await user.click(button('Actions for recording 5')!);
    await user.click(button('Find the words')!);
    expect(recordings.findWords).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'r5' }));
    await user.click(button('Actions for recording 1')!);
    expect(button('Choose scenes')).toBeNull();
    expect(button('Find the words')).toBeNull();
    await user.click(button('Delete')!);
    expect(recordings.remove).toHaveBeenCalledExactlyOnceWith('r1');
  });
});

describe('new recordings', () => {
  it('are taken without a question once they are ready', () => {
    const { recordings, again } = show({ over: { batch: { sceneIds: null, recordingIds: null }, items: [itemOf({ stage: 'finding-words' })] } });
    expect(button('Add files')?.disabled).toBe(true);
    expect(button('Move recording 2 up')?.disabled).toBe(true);
    expect(ticks()[1].disabled).toBe(false);
    expect(recordings.endBatch).not.toHaveBeenCalled();
    again({ batch: { sceneIds: null, recordingIds: ['r2'] }, items: [] });
    expect(recordings.endBatch).toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: 'Which scenes this voices' })).toBeNull();
  });

  it('can be spoken freely, without a text to read', async () => {
    const { user, recordings, again } = show();
    await user.click(button('Record')!);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Record' }));
    expect(screen.getByText('Say what the story tells, in your own words. You divide it into scenes afterwards.')).toBeTruthy();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByText(SPEECHES[0])).toBeNull();
    await user.click(button('Record')!);
    expect(recordings.record).toHaveBeenCalledExactlyOnceWith(null);
    again({ take: { sound: { wav: new Blob(['wav']), durationSeconds: 12, isSilent: false }, sceneIds: null }, recordedScenes: null });
    await user.click(button('Back')!);
    expect(document.activeElement).toBe(heading());
    expect(screen.getByText('A recording is not saved yet.')).toBeTruthy();
    await user.click(button('Record')!);
    await user.click(button('Use this recording')!);
    expect(recordings.useTake).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(heading());
  });

  it('that were read for scenes still show them', () => {
    show({ over: { take: { sound: { wav: new Blob(['wav']), durationSeconds: 12, isSilent: false }, sceneIds: ['scene-2'] } } });
    expect(screen.getByText(SPEECHES[1])).toBeTruthy();
    expect(screen.queryByText(/in your own words/)).toBeNull();
  });
});

it('offers another try when the voice cannot be read, and keeps what is on its way in sight', async () => {
  const reload = vi.fn();
  const { user } = show({ view: null, voice: { reload }, over: { items: [itemOf()] } });
  expect(screen.getByRole('alert').textContent).toBe('No connection to the app.');
  expect(button('Record')?.disabled).toBe(true);
  expect(screen.getByRole('list', { name: 'Being added' })).toBeTruthy();
  expect(screen.queryByText(/^Record, or add/)).toBeNull();
  await act(async () => undefined);
  await user.click(button('Try again')!);
  expect(reload).toHaveBeenCalledOnce();
});
