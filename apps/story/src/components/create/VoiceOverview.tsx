'use client';

import { useLayoutEffect, useRef } from 'react';
import type { SpeechVoice } from '@/lib/narration';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { lastSpeechVoice, type SceneVoiceRow } from '@/lib/voice-needs';
import { MyRecordings } from './MyRecordings';
import { PAGE_BUTTON } from './page-field';
import { ScopeMark } from './ScopeMark';
import { ownRecordings } from './recording-words';
import type { RecordingsState } from './use-recordings';
import type { StoryVoiceState } from './use-story-voice';
import type { VoicePlayer } from './use-voice-player';
import { VoiceLoadState } from './VoiceLoadState';
import { VoiceMaker } from './VoiceMaker';
import { VoiceRunStatus } from './VoiceRunStatus';
import { VoiceSceneList } from './VoiceSceneList';

export interface VoiceOverviewProps {
  scenes: StoryboardScene[];
  /** How the voice of each scene stands; [] while there is no voice to show. */
  rows: readonly SceneVoiceRow[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  /** Of the whole panel. */
  player: VoicePlayer;
  /** Who the author chose to read; null: nobody, so the reader of the last recording. */
  chosenReader: SpeechVoice | null;
  onReader: (reader: SpeechVoice) => void;
  /** Opens the page to record; null: with the scenes that do not use the author's voice yet. */
  onRecord: (sceneId: string | null) => void;
  /** Writes other words into a scene. */
  onSpeech: (sceneId: string, speech: string) => void;
  /** Opens the page *Scenes from recordings*; left out: there is none. */
  onMakeScenes?: () => void;
  onClose: () => void;
}

/** What the Voice panel shows while nothing is recorded: makes the voice of the story, and takes the author's own recordings. A run stays in sight also while the voice cannot be read. */
export function VoiceOverview({ scenes, rows, voice, recordings, player, chosenReader, onReader, onRecord, onSpeech, onMakeScenes, onClose }: VoiceOverviewProps) {
  const { view, run } = voice;
  const heading = useRef<HTMLHeadingElement>(null);
  const isLocked = voice.isStarting || voice.isOutdated || (run !== null && run.status !== 'done');
  const reader = chosenReader ?? (view === null ? null : lastSpeechVoice(view.voice));

  // Opened by its link, or back from recording: the focus follows.
  useLayoutEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-col gap-5">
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
        <VoiceMaker rows={rows} reader={reader} onReader={onReader} isLocked={isLocked} onGenerate={(sceneIds) => void voice.generate({ voice: reader, sceneIds, recordingsMade: view.voice.recordingsMade })} />
      )}
      <VoiceLoadState voice={voice} />
      <VoiceRunStatus scenes={scenes} voice={voice} />
      {player.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {player.message}
        </p>
      )}
      <MyRecordings scenes={scenes} view={view} recordings={recordings} player={player} onRecord={() => onRecord(null)} onUse={voice.changeScenes} />
      {onMakeScenes === undefined || view === null || ownRecordings(view.voice).length === 0 ? null : (
        <button type="button" onClick={onMakeScenes} className={`${PAGE_BUTTON} w-fit`}>
          Make scenes from recordings
        </button>
      )}
      {view === null ? null : <VoiceSceneList scenes={scenes} rows={rows} view={view} player={player} changeScenes={voice.changeScenes} isRecordLocked={recordings.batch !== null} onRecord={onRecord} onSpeech={onSpeech} />}
    </div>
  );
}
