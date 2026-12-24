'use client';

import { useLayoutEffect, useRef } from 'react';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DraftRecordings } from './DraftRecordings';
import { NO_RECORDINGS, NOTHING_TICKED } from './draft-words';
import { PAGE_BUTTON } from './page-field';
import { useDraftSentences } from './use-draft-sentences';
import type { RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import type { StoryVoiceState } from './use-story-voice';
import type { VoicePlayer } from './use-voice-player';
import { VoiceLoadState } from './VoiceLoadState';

export interface DraftOverviewProps {
  scenes: readonly StoryboardScene[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  sceneDraft: SceneDraftState;
  /** Of the whole page. */
  player: VoicePlayer;
  onRecord: () => void;
  onClose: () => void;
}

/** What the page *Scenes from recordings* shows while nothing is recorded: the recordings, and the scenes made of their sentences. */
export function DraftOverview({ scenes, voice, recordings, sceneDraft, player, onRecord, onClose }: DraftOverviewProps) {
  const { view } = voice;
  const heading = useRef<HTMLHeadingElement>(null);
  const drafted = useDraftSentences(view, scenes, sceneDraft.draft);
  const canTick = drafted.recordings.some(({ sentences }) => sentences.length > 0);

  // Opened by its button, or back from recording: the focus follows.
  useLayoutEffect(() => heading.current?.focus(), []);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="rounded text-2xl font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          Scenes from recordings
        </h2>
        <button type="button" onClick={onClose} className={`${PAGE_BUTTON} ml-auto`}>
          Back
        </button>
      </div>
      <VoiceLoadState voice={voice} />
      {player.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {player.message}
        </p>
      )}
      <DraftRecordings scenes={scenes} view={view} drafted={drafted.recordings} recordings={recordings} sceneDraft={sceneDraft} orderRecordings={voice.orderRecordings} player={player} onRecord={onRecord} />
      {view !== null && drafted.recordings.length === 0 ? <p className="text-sm text-slate-700">{NO_RECORDINGS}</p> : null}
      {canTick && drafted.sentences.length === 0 ? <p className="text-sm text-slate-700">{NOTHING_TICKED}</p> : null}
    </div>
  );
}
