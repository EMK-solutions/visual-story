'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { draftScenes, type DraftScene } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DraftBody } from './DraftBody';
import { DraftRecordings } from './DraftRecordings';
import { NO_RECORDINGS, NOTHING_TICKED, recordingLabel } from './draft-words';
import { PAGE_BUTTON } from './page-field';
import { useDraftSentences, type DraftRecording } from './use-draft-sentences';
import type { RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import { isProposing, type SceneProposalState } from './use-scene-proposal';
import type { StoryVoiceState } from './use-story-voice';
import { playKey, type VoicePlayer } from './use-voice-player';
import { VoiceLoadState } from './VoiceLoadState';

export interface DraftOverviewProps {
  scenes: readonly StoryboardScene[];
  voice: StoryVoiceState;
  recordings: RecordingsState;
  sceneDraft: SceneDraftState;
  /** Left out: no scenes are proposed. */
  proposal?: SceneProposalState;
  /** Of the whole page. */
  player: VoicePlayer;
  onRecord: () => void;
  /** Makes these scenes. */
  onMake: (drafted: readonly DraftScene[]) => void;
  onClose: () => void;
}

/** The name of each recording, by the id of its first sentence. */
function useNames(recordings: readonly DraftRecording[]): ReadonlyMap<string, string> {
  return useMemo(() => new Map(recordings.flatMap(({ recording, sentences: [first] }, index) => (first === undefined ? [] : [[first.id, recordingLabel(index + 1, recording.name)] as const]))), [recordings]);
}

/** Stops the sound whose button is gone: its recording was left out, or its scene joined. */
function useStopGone({ target, stop }: VoicePlayer, recordings: readonly DraftRecording[], drafted: readonly DraftScene[]): void {
  useEffect(() => {
    if (target === null) return;
    const isShown =
      recordings.some(({ recording }) => playKey.recording(recording.id) === target) ||
      drafted.some(({ id, sentences }) => playKey.drafted(id) === target || sentences.some((sentence) => playKey.sentence(sentence.id) === target));
    if (!isShown) stop(target);
  }, [target, stop, recordings, drafted]);
}

/** What the page *Scenes from recordings* shows while nothing is recorded: the recordings, and the scenes made of their sentences. */
export function DraftOverview({ scenes, voice, recordings, sceneDraft, proposal, player, onRecord, onMake, onClose }: DraftOverviewProps) {
  const { view } = voice;
  const heading = useRef<HTMLHeadingElement>(null);
  const { recordings: own, sentences } = useDraftSentences(view, scenes, sceneDraft.draft);
  const drafted = useMemo(() => draftScenes(sentences, sceneDraft.draft), [sentences, sceneDraft.draft]);
  const names = useNames(own);
  useStopGone(player, own, drafted);
  const isMaking = sceneDraft.isMaking || isProposing(proposal, 'recordings');
  const canTick = own.some(({ sentences }) => sentences.length > 0);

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
      <DraftRecordings scenes={scenes} view={view} own={own} recordings={recordings} sceneDraft={{ ...sceneDraft, isMaking }} orderRecordings={voice.orderRecordings} player={player} onRecord={onRecord} />
      {view !== null && own.length === 0 ? <p className="text-sm text-slate-700">{NO_RECORDINGS}</p> : null}
      {canTick && sentences.length === 0 ? <p className="text-sm text-slate-700">{NOTHING_TICKED}</p> : null}
      <DraftBody source="recordings" sentences={sentences} drafted={drafted} names={names} existing={scenes} sceneDraft={sceneDraft} proposal={proposal} player={player} isOutdated={voice.isOutdated} onMake={() => onMake(drafted)} />
    </div>
  );
}
