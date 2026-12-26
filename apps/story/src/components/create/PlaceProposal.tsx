'use client';

import { useEffect, useId, useRef, type RefObject } from 'react';
import type { VoiceProposal } from '@/lib/voice-proposal';
import { ProposalButtons } from './ProposalButtons';
import { ProposedScenes } from './ProposedScenes';
import { notHeardWords } from './recording-words';
import { UnusedWords } from './UnusedWords';
import { useProposal, type ProposalOptions } from './use-proposal';
import { playKey, type VoicePlayer } from './use-voice-player';
import { WholeRecording } from './WholeRecording';

export interface PlaceProposalProps extends ProposalOptions {
  /** Of the whole panel. */
  player: VoicePlayer;
}

/** The question answers a press in its part of the page, or the button that was pressed is off by now. An author who is elsewhere is left there. */
function useFocusOnOpen(heading: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const focused = document.activeElement;
    const part = heading.current?.closest('section');
    if (focused === null || focused === document.body || part?.contains(focused)) heading.current?.focus();
  }, [heading]);
}

/** Stops the sound of a row when the row goes away: its button goes with it. */
function useSilentAfter(proposal: VoiceProposal | null, { stop }: VoicePlayer): void {
  useEffect(() => () => proposal?.rows.forEach(({ sceneId }) => stop(playKey.proposed(sceneId))), [proposal, stop]);
}

/** The question after recordings have words: which scenes they voice. Nothing is changed before the author says so. */
export function PlaceProposal({ player, ...options }: PlaceProposalProps) {
  const { scenes, view, batch } = options;
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const state = useProposal(options);
  const { proposal, wholeSceneId } = state;
  const isUnfitting = proposal !== null && (proposal.rows.length === 0 || wholeSceneId !== null);
  const known = batch.recordingIds.filter((id) => Object.hasOwn(view.transcripts, id));

  useFocusOnOpen(heading);
  useSilentAfter(proposal, player);

  return (
    <div role="group" aria-labelledby={headingId} className="flex flex-col gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3">
      <h4 ref={heading} id={headingId} tabIndex={-1} className="w-fit rounded text-sm font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
        Which scenes this voices
      </h4>
      {proposal === null ? (
        <p role="status" className="text-sm text-slate-600">
          Comparing with the script…
        </p>
      ) : null}
      {isUnfitting ? <p className="text-sm text-slate-700">These words fit no scene of the script.</p> : null}
      {isUnfitting && known.length === 1 ? <WholeRecording scenes={scenes} state={state} /> : null}
      <ProposedScenes scenes={scenes} view={view} player={player} state={state} />
      {proposal === null || proposal.notHeard.length === 0 ? null : <p className="text-[13px] text-amber-800">{notHeardWords(proposal.notHeard)}</p>}
      {proposal === null ? null : <UnusedWords unused={proposal.unused} recordings={view.voice.recordings} />}
      {state.message === null ? null : (
        <p role="alert" className="text-sm text-amber-800">
          {state.message}
        </p>
      )}
      <ProposalButtons state={state} onClose={options.onClose} />
    </div>
  );
}
