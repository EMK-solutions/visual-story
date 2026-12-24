'use client';

import { useEffect, useRef, useState } from 'react';
import type { SceneVoiceChanges, VoiceView } from '@/lib/story-voice';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { proposalChanges, proposalSteps, wholeRow, type ProposalBatch, type VoiceProposal } from '@/lib/voice-proposal';

/** Lets the page draw first: comparing a long recording with a long script holds it up. */
const COMPARE_DELAY_MS = 30;

export interface ProposalOptions {
  scenes: readonly StoryboardScene[];
  view: VoiceView;
  batch: ProposalBatch;
  /** Rejects with a sentence. */
  onUse: (changes: SceneVoiceChanges) => Promise<void>;
  onClose: () => void;
}

export interface ProposalState {
  /** Null while it is worked out. */
  proposal: VoiceProposal | null;
  /** By scene id. */
  ticked: ReadonlySet<string>;
  tick(sceneId: string, isTicked: boolean): void;
  /** The scene that is to have the whole recording, chosen when nothing fits; null: none. */
  wholeSceneId: string | null;
  chooseWhole(sceneId: string): void;
  isSending: boolean;
  /** Why it could not be used. */
  message: string | null;
  /** Gives the ticked scenes their parts in one change, then closes. After a failure the question stays. */
  send(): Promise<void>;
}

const tickedIn = ({ rows }: VoiceProposal): Set<string> => new Set(rows.filter(({ isTicked }) => isTicked).map(({ sceneId }) => sceneId));

/** Works the proposal out once, from what was there when the question opened: a later read of the voice does not start it again. */
function useWorkedOut(options: ProposalOptions, onDone: (proposal: VoiceProposal) => void): void {
  const first = useRef({ options, onDone });
  useEffect(() => {
    const opened = first.current.options;
    const steps = proposalSteps(opened.scenes, opened.view, opened.batch);
    const next = (): void => {
      const step = steps.next();
      // Between two recordings the page has a turn; one that is closed then drops the rest.
      if (step.done) first.current.onDone(step.value);
      else timer = setTimeout(next);
    };
    let timer = setTimeout(next, COMPARE_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
}

/** Which scenes the recordings of a batch would voice, and what the author chooses of it. */
export function useProposal(options: ProposalOptions): ProposalState {
  const { scenes, view, batch, onUse, onClose } = options;
  const [proposal, setProposal] = useState<VoiceProposal | null>(null);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [wholeSceneId, setWholeSceneId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const show = (next: VoiceProposal): void => {
    setProposal(next);
    setTicked(tickedIn(next));
  };

  useWorkedOut(options, show);

  const tick = (sceneId: string, isTicked: boolean): void => {
    const others = [...ticked].filter((id) => id !== sceneId);
    setTicked(new Set(isTicked ? [...others, sceneId] : others));
  };

  const chooseWhole = (sceneId: string): void => {
    const row = wholeRow(scenes, view, batch.recordingIds, sceneId);
    if (row === null) return;
    setWholeSceneId(sceneId);
    show({ rows: [row], unused: [], notHeard: [] });
  };

  const send = async (): Promise<void> => {
    if (proposal === null || isSending) return;
    setIsSending(true);
    setMessage(null);
    try {
      await onUse(proposalChanges(proposal.rows, ticked));
      onClose();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The scenes could not be changed.');
      setIsSending(false);
    }
  };

  return { proposal, ticked, tick, wholeSceneId, chooseWhole, isSending, message, send };
}
