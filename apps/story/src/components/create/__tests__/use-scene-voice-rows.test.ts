// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_VOICE, sceneVoiceState, type Recording, type SceneVoice, type VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneStats } from '@/lib/storyboard-scenes';
import { OWN_STATE_DELAY_MS, useSceneVoiceRows } from '../use-scene-voice-rows';

vi.mock('@/lib/story-voice', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/story-voice')>();
  return { ...real, sceneVoiceState: vi.fn(real.sceneVoiceState) };
});

const scene = (id: string, speech = 'Red apples grow here.'): StoryboardScene => ({ id, title: id, shows: '', speech });
const own = (id: string): Recording => ({ id, source: 'microphone', name: 'Take', durationSeconds: 9 });
const mine = (recordingId: string, toSeconds = 4): SceneVoice => ({ own: [{ recordingId, fromSeconds: 0, toSeconds }], use: 'own' });
const transcript = (...texts: string[]) => ({ words: texts.map((text, index) => ({ text, startSeconds: index * 0.5, endSeconds: index * 0.5 + 0.4 })), durationSeconds: 9 });
const APPLES = transcript('Red', 'apples', 'grow', 'here.');
const GENERATED: Recording = { id: 'r3', source: 'generated', name: 'Scene', durationSeconds: 9, spokenText: 'Red apples grow here.', voiceName: 'Sulafat' };

/** Scenes a and b have an own voice, c a generated one; all fit. */
const VIEW: VoiceView = {
  voice: { ...EMPTY_VOICE, recordings: [own('r1'), own('r2'), GENERATED], recordingsMade: 3, scenes: { 'scene-a': mine('r1'), 'scene-b': mine('r2'), 'scene-c': { generated: [{ recordingId: 'r3', fromSeconds: 0, toSeconds: 9 }], use: 'generated' } } },
  transcripts: { r1: APPLES, r2: APPLES },
};
const SCENES = [scene('scene-a'), scene('scene-b'), scene('scene-c')];
const [A, B, C] = SCENES;

const compared = (id: string): number => vi.mocked(sceneVoiceState).mock.calls.filter(([, sceneId]) => sceneId === id).length;
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

function show(scenes: StoryboardScene[] = SCENES, view: VoiceView | null = VIEW) {
  const hook = renderHook((props: { scenes: StoryboardScene[]; view: VoiceView | null }) => useSceneVoiceRows(props.scenes, props.view), { initialProps: { scenes, view } });
  const states = () => hook.result.current?.map(({ sceneId, state }) => [sceneId, state.kind]);
  return { ...hook, states };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sceneVoiceState).mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useSceneVoiceRows', () => {
  it('compares an own voice once, when the typing has stopped', () => {
    const { rerender, result, states } = show();
    expect([compared('scene-a'), compared('scene-b')]).toEqual([1, 1]);
    let typed = A;
    for (let count = 1; count <= 10; count += 1) {
      typed = scene('scene-a', `Red apples grow here.${' More'.repeat(count)}`);
      rerender({ scenes: [typed, B, C], view: VIEW });
      pass(OWN_STATE_DELAY_MS - 1);
    }
    expect(compared('scene-a')).toBe(1);
    expect(result.current?.[0]).toMatchObject({ state: { kind: 'fits' }, estimateSeconds: sceneStats(typed).seconds });
    pass(1);
    expect(states()?.[0]).toEqual(['scene-a', 'differs']);
    expect(result.current?.[0].state).toEqual({ kind: 'differs', words: 10 });
    expect([compared('scene-a'), compared('scene-b')]).toEqual([2, 1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('waits for the typing in another scene too', () => {
    const { rerender, states } = show();
    const changed = scene('scene-a', 'Red apples.');
    rerender({ scenes: [changed, B, C], view: VIEW });
    pass(OWN_STATE_DELAY_MS - 1);
    rerender({ scenes: [changed, B, scene('scene-c', 'Pears.')], view: VIEW });
    pass(OWN_STATE_DELAY_MS - 1);
    expect(states()?.[0]).toEqual(['scene-a', 'fits']);
    pass(1);
    expect(states()?.[0]).toEqual(['scene-a', 'differs']);
  });

  it('does not compare the same words again', () => {
    const { rerender } = show();
    rerender({ scenes: SCENES.map((one) => ({ ...one, title: 'New' })), view: { ...VIEW } });
    expect(vi.getTimerCount()).toBe(0);
    pass(OWN_STATE_DELAY_MS);
    expect([compared('scene-a'), compared('scene-b')]).toEqual([1, 1]);
  });

  it('is right at once when the earlier words are back', () => {
    const { rerender, states } = show();
    rerender({ scenes: [scene('scene-a', 'Red'), B, C], view: VIEW });
    rerender({ scenes: SCENES, view: VIEW });
    expect(states()?.[0]).toEqual(['scene-a', 'fits']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('says at once that a generated voice is out of date', () => {
    const { rerender, states } = show();
    rerender({ scenes: [A, B, scene('scene-c', 'Pears.')], view: VIEW });
    expect(states()?.[2]).toEqual(['scene-c', 'out-of-date']);
  });

  it('compares at once with another part, also in the middle of typing', () => {
    const { rerender, result } = show();
    const scenes = [scene('scene-a', 'Red apples.'), B, C];
    rerender({ scenes, view: VIEW });
    rerender({ scenes, view: { ...VIEW, voice: { ...VIEW.voice, scenes: { ...VIEW.voice.scenes, 'scene-a': mine('r1', 0.95) } } } });
    expect(result.current?.[0]).toMatchObject({ state: { kind: 'fits' }, voiceSeconds: 0.95 });
    expect(compared('scene-b')).toBe(1);
  });

  it('compares at once when the words of a recording arrive', () => {
    const { rerender, states } = show(SCENES, { ...VIEW, transcripts: { r2: APPLES } });
    expect(states()?.[0]).toEqual(['scene-a', 'not-transcribed']);
    rerender({ scenes: SCENES, view: VIEW });
    expect(states()?.[0]).toEqual(['scene-a', 'fits']);
  });

  it('follows scenes that are added, moved and deleted', () => {
    const { rerender, states } = show([A, C]);
    rerender({ scenes: [C, scene('scene-b', 'Pears.'), A, scene('scene-d')], view: VIEW });
    expect(states()).toEqual([['scene-c', 'fits'], ['scene-b', 'differs'], ['scene-a', 'fits'], ['scene-d', 'none']]);
    rerender({ scenes: [A], view: VIEW });
    expect(states()).toEqual([['scene-a', 'fits']]);
    expect(compared('scene-a')).toBe(1);
  });

  it('has no rows without a voice', () => {
    const { rerender, result, states } = show(SCENES, null);
    expect(result.current).toBeUndefined();
    rerender({ scenes: SCENES, view: VIEW });
    expect(states()?.[0]).toEqual(['scene-a', 'fits']);
  });

  it('leaves no timer behind', () => {
    const { rerender, unmount } = show();
    rerender({ scenes: [scene('scene-a', 'Red'), B, C], view: VIEW });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
