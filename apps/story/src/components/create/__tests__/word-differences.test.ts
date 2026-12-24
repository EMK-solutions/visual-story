// @vitest-environment jsdom
import { cleanup, configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STORY_FORMAT } from '@/lib/story-format';
import { SCENE_LIMITS, type StoryboardScene } from '@/lib/storyboard-doc';
import type { VoiceView } from '@/lib/story-voice';
import { ScenesStep } from '../ScenesStep';
import { shownPieces } from '../shown-pieces';
import { useScriptPlace } from '../use-script-place';
import type { StoryVoiceState } from '../use-story-voice';
import { recordingsStateOf } from './recordings-state';
import { partOf, saidView, SPOKEN_SCENES } from './spoken-scenes';
import { voiceStateOf } from './voice-state';

// The default of one second is too short when all test files run at once.
configure({ asyncUtilTimeout: 5_000 });
vi.setConfig({ testTimeout: 30_000 });

const own = (id: string, seconds: number) => ({ own: [partOf(id, 0, seconds)], use: 'own' as const });
/** Scene 1 has two lines. One of its words was said differently, and one was added; scene 2 has a word less. */
const VIEW = saidView({ r1: 'Red pears grow here now We sell them', r2: 'Yellow taxis wait' }, { 'scene-1': own('r1', 4), 'scene-2': own('r2', 1.5) });
const SCENES = SPOKEN_SCENES.slice(0, 2).map((scene, index): StoryboardScene => (index === 0 ? { ...scene, speech: 'Red apples grow here.\nWe sell them.' } : scene));

let latest: StoryboardScene[] = [];
function show(initial = SCENES, view: VoiceView = VIEW) {
  const voice: StoryVoiceState = voiceStateOf(view);
  const recordings = recordingsStateOf();
  function Harness() {
    const [scenes, setScenes] = useState(initial);
    latest = scenes;
    const place = useScriptPlace();
    return createElement(ScenesStep, { scenes, update: setScenes, format: DEFAULT_STORY_FORMAT, name: 'Q3', rename: () => undefined, place, storyboardId: 'q3', voice, recordings });
  }
  render(createElement(Harness));
  return { user: userEvent.setup(), voice, recordings };
}
type User = ReturnType<typeof userEvent.setup>;
const button = (name: string | RegExp) => screen.queryByRole<HTMLButtonElement>('button', { name });
const state = (n: number) => button(new RegExp(`differs? in scene ${n}$`));
const open = async (user: User, n: number) => {
  if (button('Done') === null) await user.click(button(/^Voice/)!);
  await user.click(state(n)!);
};
const shown = () => screen.queryAllByTestId('word-differences').map((item) => item.textContent);
const marked = (tag: 'del' | 'ins') => [...screen.getByTestId('word-differences').querySelectorAll(tag)].map((item) => item.textContent);

afterEach(cleanup);

describe('the pieces', () => {
  it('have the script first, and a space between any two', () => {
    const pieces = shownPieces([
      { isSame: false, script: '', said: 'So' },
      { isSame: true, script: 'red', said: 'red' },
      { isSame: false, script: '\napples', said: 'pears' },
      { isSame: false, script: ' here', said: '' },
    ]);
    expect(pieces).toEqual([
      { kind: 'recording', before: '', text: 'So' },
      { kind: 'same', before: ' ', text: 'red' },
      { kind: 'script', before: '\n', text: 'apples' },
      { kind: 'recording', before: ' ', text: 'pears' },
      { kind: 'script', before: ' ', text: 'here' },
    ]);
  });
});

describe('words that differ', () => {
  it('open under their scene, one at a time, and change nothing', async () => {
    const { user, voice } = show();
    await user.click(button(/^Voice/)!);
    expect(state(1)?.textContent).toBe('2 words differ');
    expect(state(1)?.getAttribute('aria-expanded')).toBe('false');
    await user.click(state(1)!);
    expect(state(1)?.getAttribute('aria-expanded')).toBe('true');
    expect([marked('del'), marked('ins')]).toEqual([['apples'], ['pears', 'now']]);
    expect(shown()[0]).toContain('\nWe sell them.');
    expect(screen.getByText('Struck through: only in the script. Underlined: only in the recording.')).toBeTruthy();
    expect(screen.getByText('Or leave it as it is: the scene plays the recording.')).toBeTruthy();
    await user.click(state(2)!);
    expect(shown()).toEqual(['Yellow taxis wait outside.']);
    expect(marked('del')).toEqual(['outside.']);
    await user.click(state(2)!);
    expect(shown()).toEqual([]);
    expect(latest).toBe(SCENES);
    expect(voice.changeScenes).not.toHaveBeenCalled();
  });

  it('are written into that scene only, and lines and other words stay', async () => {
    const { user } = show();
    await open(user, 1);
    await user.click(button('Use the recorded words')!);
    expect(latest[0].speech).toBe('Red pears grow here. now.\nWe sell them.');
    expect(latest[1]).toBe(SCENES[1]);
    expect(shown()).toEqual([]);
    const list = screen.getByRole('list', { name: 'Voice of the scenes' });
    expect(document.activeElement).toBe(list);
    await waitFor(() => expect(within(list).getAllByRole('listitem')[0].textContent).toContain('My voice'));
  });

  it('can be recorded again', async () => {
    const { user } = show();
    await open(user, 2);
    await user.click(button('Record again')!);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'From' }).value).toBe('scene-2');
  });

  it('are not written when they are too long for a scene', async () => {
    const long = 'x'.repeat(SCENE_LIMITS.speech);
    const { user } = show(SCENES, saidView({ r1: long, r2: 'Yellow taxis wait' }, { 'scene-1': own('r1', 0.5) }));
    await open(user, 1);
    expect(button('Use the recorded words')?.disabled).toBe(true);
    expect(screen.getByText('The recorded words are too long for one scene.')).toBeTruthy();
  });
});
