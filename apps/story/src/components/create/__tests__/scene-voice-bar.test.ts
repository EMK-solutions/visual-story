// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { sceneVoiceRows } from '@/lib/voice-needs';
import { sceneSources } from '../scene-sources';
import { SceneVoiceBar } from '../SceneVoiceBar';
import { DOC_ID } from './fake-api';
import { voiceViewOf } from './voice-state';

const scene = (id: string, speech: string): StoryboardScene => ({ id, title: '', shows: '', speech });
const SCENES = [scene('scene-a', 'The time is right.'), scene('scene-b', 'We start in May.')];

function show(view: VoiceView) {
  const changeScenes = vi.fn(async () => undefined);
  const onOpenVoice = vi.fn();
  render(createElement(SceneVoiceBar, { storyboardId: DOC_ID, scene: SCENES[0], scenes: SCENES, row: sceneVoiceRows(SCENES, view)[0], view, changeScenes, onSpeech: vi.fn(), onOpenVoice }));
  return { changeScenes, onOpenVoice };
}
const button = (name: string) => screen.queryByRole('button', { name });

/** One own recording, of which each scene plays a half. */
const SHARED: VoiceView = {
  voice: {
    schema: 1,
    recordings: [{ id: 'r1', source: 'sound-file', name: 'talk.m4a', durationSeconds: 80 }],
    recordingsMade: 1,
    scenes: {
      'scene-a': { own: [{ recordingId: 'r1', fromSeconds: 0, toSeconds: 40 }], use: 'own' },
      'scene-b': { own: [{ recordingId: 'r1', fromSeconds: 40, toSeconds: 80 }], use: 'own' },
    },
  },
  transcripts: {},
};

afterEach(cleanup);

describe('the voice of the open scene', () => {
  it('says there is none, and opens the panel', async () => {
    const user = userEvent.setup();
    const { onOpenVoice } = show(voiceViewOf({}));
    expect(screen.getByText('No voice yet')).toBeTruthy();
    expect(button('Play the voice')).toBeNull();
    await user.click(button('Add voice')!);
    expect(onOpenVoice).toHaveBeenCalledOnce();
  });

  it('deletes a generated voice only after a question', async () => {
    const user = userEvent.setup();
    const { changeScenes } = show(voiceViewOf({ 'scene-a': { text: 'The time is right.' } }));
    expect(button('Play the voice')).toBeTruthy();
    await user.click(button('Delete voice')!);
    expect(changeScenes).not.toHaveBeenCalled();
    await user.click(button('Yes, delete')!);
    expect(changeScenes).toHaveBeenCalledExactlyOnceWith({ 'scene-a': { generated: null } });
  });

  it('says which stretch of my recording it plays and who else does, and takes it from the scene', async () => {
    const user = userEvent.setup();
    const { changeScenes } = show(SHARED);
    expect(screen.getByText('"talk.m4a", 0:00–0:40 of 1:20 · also used by scene 2')).toBeTruthy();
    await user.click(button('Remove from scene')!);
    expect(changeScenes).toHaveBeenCalledExactlyOnceWith({ 'scene-a': { own: null } });
  });

  it('names no source for a generated voice that only this scene has', () => {
    expect(sceneSources(voiceViewOf({ 'scene-a': { text: 'x' } }).voice, SCENES, 'scene-a')).toEqual([]);
  });
});
