'use client';

import { useEffect, useRef, useState } from 'react';
import type { DraftScene } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import type { SceneVoiceRow } from '@/lib/voice-needs';
import { DraftOverview } from './DraftOverview';
import { RecordPage } from './RecordPage';
import { hasWaiting, type RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import type { SceneProposalState } from './use-scene-proposal';
import type { StoryVoiceState } from './use-story-voice';
import { useVoicePlayer } from './use-voice-player';

export interface DraftPageProps {
  storyboardId: string;
  /** Those of the story; the new ones come after them. */
  scenes: readonly StoryboardScene[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  sceneDraft: SceneDraftState;
  /** Left out: no scenes are proposed. */
  proposal?: SceneProposalState;
  onClose: () => void;
  /** The first of the new scenes, and how many there are. */
  onMade: (sceneId: string, count: number) => void;
}

const NO_ROWS: readonly SceneVoiceRow[] = [];

/** In the place of the scene: new scenes made of the author's recordings, or the page to record. That page opens by itself while a recording waits to be used. */
export function DraftPage({ storyboardId, scenes, voice, recordings, sceneDraft, proposal, onClose, onMade }: DraftPageProps) {
  const player = useVoicePlayer(storyboardId);
  const [isRecording, setIsRecording] = useState(() => hasWaiting(recordings) || recordings.recorder.state.kind !== 'idle');
  const { batch, endBatch } = recordings;
  const isAsking = batch !== null && batch.recordingIds !== null;

  // Which scenes they voice is not asked here: their words become new ones.
  useEffect(() => {
    if (isAsking) endBatch();
  });

  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const make = async (drafted: readonly DraftScene[]): Promise<void> => {
    const sceneId = await sceneDraft.make(drafted);
    // An author who has gone elsewhere stays there; the new scenes are in the list.
    if (sceneId !== null && isOpen.current) onMade(sceneId, drafted.length);
  };

  const openRecord = () => {
    // Its button goes away, and a sound that is still loading would start while the microphone is on.
    if (player.target !== null) player.stop(player.target);
    setIsRecording(true);
  };
  return (
    <div className="max-w-3xl">
      {isRecording ? (
        <RecordPage scenes={scenes} rows={NO_ROWS} recordings={recordings} sceneId={null} isFree onClose={() => setIsRecording(false)} />
      ) : (
        <DraftOverview scenes={scenes} voice={voice} recordings={recordings} sceneDraft={sceneDraft} proposal={proposal} player={player} onRecord={openRecord} onMake={(drafted) => void make(drafted)} onClose={onClose} />
      )}
      <audio ref={player.audio} hidden data-testid="voice-sound" />
    </div>
  );
}
