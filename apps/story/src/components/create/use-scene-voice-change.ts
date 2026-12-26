'use client';

import { useState } from 'react';
import type { SceneVoiceChange } from '@/lib/story-voice';
import type { StoryVoiceState } from './use-story-voice';

/** Changes the voice of one scene, and keeps why the last change failed. */
export function useSceneVoiceChange(changeScenes: StoryVoiceState['changeScenes']) {
  const [message, setMessage] = useState<string | null>(null);
  const change = async (sceneId: string, next: SceneVoiceChange): Promise<void> => {
    setMessage(null);
    try {
      await changeScenes({ [sceneId]: next });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The voice of the scene could not be changed.');
    }
  };
  return { message, change };
}
