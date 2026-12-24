'use client';

import { useState } from 'react';
import type { SpeechVoice } from '@/lib/narration';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { RecordPage } from './RecordPage';
import { hasWaiting, type RecordingsState } from './use-recordings';
import type { StoryVoiceState } from './use-story-voice';
import { useVoicePlayer } from './use-voice-player';
import { VoiceOverview } from './VoiceOverview';

export interface VoicePanelProps {
  storyboardId: string;
  scenes: StoryboardScene[];
  /** How the voice of each scene stands; [] while there is no voice to show. */
  rows: readonly SceneVoiceRow[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  /** Writes other words into a scene. */
  onSpeech: (sceneId: string, speech: string) => void;
  /** Opens the page *Scenes from recordings*; left out: there is none. */
  onMakeScenes?: () => void;
  onClose: () => void;
}

/** What the page to record starts with; a null scene: those that do not use the author's voice yet. */
interface RecordStart {
  sceneId: string | null;
}

/** In the place of the scene: the voice of the story and the author's own recordings, or the page to record. That page opens by itself while a recording waits to be used. */
export function VoicePanel({ storyboardId, scenes, rows, voice, recordings, onSpeech, onMakeScenes, onClose }: VoicePanelProps) {
  const player = useVoicePlayer(storyboardId);
  const [chosenReader, setChosenReader] = useState<SpeechVoice | null>(null);
  const [start, setStart] = useState<RecordStart | null>(() => (hasWaiting(recordings) || recordings.recorder.state.kind !== 'idle' ? { sceneId: null } : null));
  const openRecord = (sceneId: string | null) => {
    // Its button goes away, and a sound that is still loading would start while the microphone is on.
    if (player.target !== null) player.stop(player.target);
    setStart({ sceneId });
  };
  return (
    <div className="max-w-3xl">
      {start === null ? (
        <VoiceOverview scenes={scenes} rows={rows} voice={voice} recordings={recordings} player={player} chosenReader={chosenReader} onReader={setChosenReader} onRecord={openRecord} onSpeech={onSpeech} onMakeScenes={onMakeScenes} onClose={onClose} />
      ) : (
        <RecordPage scenes={scenes} rows={rows} recordings={recordings} sceneId={start.sceneId} onClose={() => setStart(null)} />
      )}
      <audio ref={player.audio} hidden data-testid="voice-sound" />
    </div>
  );
}
