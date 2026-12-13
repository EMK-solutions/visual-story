// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { pauseOtherSounds } from '../single-sound';

function media(tag: 'audio' | 'video', isPlaying: boolean) {
  const element = document.createElement(tag);
  vi.spyOn(element, 'paused', 'get').mockReturnValue(!isPlaying);
  return { element, pause: vi.spyOn(element, 'pause').mockImplementation(() => undefined) };
}

describe('pauseOtherSounds', () => {
  it('pauses what plays, except the one that started', () => {
    const [story, panel, film, silent] = [media('audio', true), media('audio', true), media('video', true), media('audio', false)];
    const root = document.createElement('div');
    root.append(story.element, panel.element, film.element, silent.element);
    pauseOtherSounds(root, panel.element);
    expect([story, panel, film, silent].map(({ pause }) => pause.mock.calls.length)).toEqual([1, 0, 1, 0]);
  });

  it('pauses all when none may play', () => {
    const only = media('audio', true);
    const root = document.createElement('div');
    root.append(only.element);
    pauseOtherSounds(root, null);
    expect(only.pause).toHaveBeenCalledTimes(1);
  });
});
