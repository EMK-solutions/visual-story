'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { SpeechVoice } from '@/lib/narration';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { lastSpeechVoice, type SceneVoiceRow } from '@/lib/voice-needs';
import { MyRecordings } from './MyRecordings';
import { PAGE_BUTTON } from './page-field';
import { ScopeMark } from './ScopeMark';
import type { RecordingsState } from './use-recordings';
import type { StoryVoiceState } from './use-story-voice';
import { useVoicePlayer } from './use-voice-player';
import { VoiceMaker } from './VoiceMaker';
import { VoiceRunStatus } from './VoiceRunStatus';
import { VoiceSceneList } from './VoiceSceneList';

export interface VoicePanelProps {
  storyboardId: string;
  scenes: StoryboardScene[];
  /** How the voice of each scene stands; [] while there is no voice to show. */
  rows: readonly SceneVoiceRow[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  onClose: () => void;
}

/** In the place of the scene: makes the voice of the story, and takes the author's own recordings. A run stays in sight also while the voice cannot be read. */
export function VoicePanel({ storyboardId, scenes, rows, voice, recordings, onClose }: VoicePanelProps) {
  const { view, run } = voice;
  const player = useVoicePlayer(storyboardId);
  const heading = useRef<HTMLHeadingElement>(null);
  /** Null: nobody chosen, so the reader of the last recording. */
  const [chosen, setChosen] = useState<SpeechVoice | null>(null);
  const isLocked = voice.isStarting || voice.isOutdated || (run !== null && run.status !== 'done');
  const reader = chosen ?? (view === null ? null : lastSpeechVoice(view.voice));

  // Opened by its link: the focus follows.
  useLayoutEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="rounded text-2xl font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          Voice
        </h2>
        <ScopeMark of="all" />
        <button type="button" onClick={onClose} className={`${PAGE_BUTTON} ml-auto`}>
          Done
        </button>
      </div>
      {view === null || reader === null ? null : (
        <VoiceMaker rows={rows} reader={reader} onReader={setChosen} isLocked={isLocked} onGenerate={(sceneIds) => void voice.generate({ voice: reader, sceneIds, recordingsMade: view.voice.recordingsMade })} />
      )}
      {voice.status === 'loading' ? <p className="text-sm text-slate-600">Loading the voice…</p> : null}
      {voice.status === 'failed' ? (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-amber-800">
            {voice.loadMessage}
          </p>
          <button type="button" onClick={voice.reload} className={PAGE_BUTTON}>
            Try again
          </button>
        </div>
      ) : null}
      <VoiceRunStatus scenes={scenes} voice={voice} />
      {player.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {player.message}
        </p>
      )}
      <MyRecordings scenes={scenes} view={view} recordings={recordings} player={player} onUse={voice.changeScenes} />
      {view === null ? null : <VoiceSceneList scenes={scenes} rows={rows} view={view} player={player} />}
      <audio ref={player.audio} hidden data-testid="voice-sound" />
    </div>
  );
}
