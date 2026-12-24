// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { withSceneChanges, type SceneVoice, type SceneVoiceChanges } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneVoiceRows } from '@/lib/voice-needs';
import type { RecordingsState } from '../use-recordings';
import { VoicePanel } from '../VoicePanel';
import { DOC_ID } from './fake-api';
import { recordingsStateOf } from './recordings-state';
import { partOf, saidView, SPEECHES, SPOKEN_SCENES } from './spoken-scenes';
import { voiceStateOf } from './voice-state';

// Long ways of clicks take their time when all test files run at once.
vi.setConfig({ testTimeout: 30_000 });

const OWN = [partOf('r1', 0, 2)];
const GENERATED = [partOf('r9', 0, 5)];
const BOTH = { own: OWN, generated: GENERATED };

interface Options {
  scene?: SceneVoice;
  speech?: string;
  recordings?: Partial<RecordingsState>;
  changeScenes?: (changes: SceneVoiceChanges) => Promise<void>;
}

/** The panel with one scene; the voice changes as in the app. r1 is the author's, r9 is generated from *Hello.* */
function show({ scene, speech = SPEECHES[0], recordings, changeScenes }: Options = {}) {
  const scenes: StoryboardScene[] = [{ ...SPOKEN_SCENES[0], speech }];
  const changes = vi.fn(changeScenes);
  function Harness() {
    const [view, setView] = useState(() => saidView({ r1: SPEECHES[0] }, scene === undefined ? {} : { 'scene-1': scene }));
    const change = async (next: SceneVoiceChanges) => {
      await changes(next);
      setView((before) => ({ ...before, voice: withSceneChanges(before.voice, next) }));
    };
    return createElement(VoicePanel, { storyboardId: DOC_ID, scenes, rows: sceneVoiceRows(scenes, view), voice: voiceStateOf(view, { changeScenes: change }), recordings: recordingsStateOf(recordings), onSpeech: () => undefined, onClose: () => undefined });
  }
  render(createElement(Harness));
  return { user: userEvent.setup(), changes };
}
const NAME = 'Voice of scene 1';
const menu = () => screen.queryByRole<HTMLButtonElement>('button', { name: NAME });
const row = () => within(screen.getByRole('list', { name: 'Voice of the scenes' })).getByRole('listitem');
const entries = () => within(row()).getAllByRole('button').filter((item) => !item.hasAttribute('aria-label')).map((item) => item.textContent);
const choose = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(menu()!);
  await user.click(screen.getByRole('button', { name }));
};

afterEach(cleanup);

describe('what is offered', () => {
  it.each<[string, SceneVoice | undefined, string, string[]]>([
    ['no voice', undefined, SPEECHES[0], ['Record']],
    ['a generated one', { generated: GENERATED, use: 'generated' }, SPEECHES[0], ['Record']],
    ['my voice', { own: OWN, use: 'own' }, SPEECHES[0], ['Record again', 'Remove my voice']],
    ['both, mine in use', { ...BOTH, use: 'own' }, SPEECHES[0], ['Record again', 'Use the generated voice', 'Remove my voice']],
    ['both, the generated one in use', { ...BOTH, use: 'generated' }, SPEECHES[0], ['Record', 'Use my voice', 'Remove my voice']],
    ['my voice and no words', { own: OWN, use: 'own' }, '', ['Remove my voice']],
  ])('with %s', async (_what, scene, speech, expected) => {
    const { user } = show({ scene, speech });
    await user.click(menu()!);
    expect(entries()).toEqual(expected);
  });

  it('is nothing without words and without my voice', () => {
    show({ speech: '' });
    expect(menu()).toBeNull();
  });

  it('has no recording while others are added', async () => {
    const { user } = show({ scene: { ...BOTH, use: 'own' }, recordings: { batch: { sceneIds: null, recordingIds: null } } });
    await user.click(menu()!);
    expect(['Record again', 'Use the generated voice'].map((name) => screen.getByRole<HTMLButtonElement>('button', { name }).disabled)).toEqual([true, false]);
  });
});

describe('a change', () => {
  it('switches to the generated voice, which was made from other words, and back', async () => {
    const { user, changes } = show({ scene: { ...BOTH, use: 'own' } });
    expect(row().textContent).toContain('My voice');
    await choose(user, 'Use the generated voice');
    expect(changes).toHaveBeenLastCalledWith({ 'scene-1': { use: 'generated' } });
    expect(row().textContent).toContain('Voice out of date');
    expect(document.activeElement).toBe(menu());
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Generate voice' }).disabled).toBe(false);
    await choose(user, 'Use my voice');
    expect(changes).toHaveBeenLastCalledWith({ 'scene-1': { use: 'own' } });
    expect(row().textContent).toContain('My voice');
  });

  it('removes my voice and leaves the recording in the list', async () => {
    const { user, changes } = show({ scene: { own: OWN, use: 'own' }, speech: '' });
    await choose(user, 'Remove my voice');
    expect(changes).toHaveBeenCalledExactlyOnceWith({ 'scene-1': { own: null } });
    expect(menu()).toBeNull();
    // Its menu is gone.
    expect(document.activeElement).toBe(screen.getByRole('list', { name: 'Voice of the scenes' }));
    expect(within(screen.getByRole('list', { name: 'My recordings' })).getByRole('listitem').textContent).toContain('Not used');
  });

  it('says why it failed, until the next one', async () => {
    const { user, changes } = show({ scene: { ...BOTH, use: 'own' } });
    changes.mockRejectedValueOnce(new Error('No connection to the app.'));
    await choose(user, 'Use the generated voice');
    expect(screen.getByRole('alert').textContent).toBe('No connection to the app.');
    await choose(user, 'Use the generated voice');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

it('opens the page to record with that scene', async () => {
  const { user } = show({ scene: { own: OWN, use: 'own' } });
  await choose(user, 'Record again');
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Record' }));
  expect(['From', 'to'].map((name) => screen.getByRole<HTMLSelectElement>('combobox', { name }).value)).toEqual(['scene-1', 'scene-1']);
});
