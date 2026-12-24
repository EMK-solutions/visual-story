'use client';

import type { DraftScene, DraftSentence } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DraftFooter } from './DraftFooter';
import { DraftScenes } from './DraftScenes';
import type { ProposalSource } from './proposal-words';
import { ProposeScenes } from './ProposeScenes';
import type { SceneDraftState } from './use-scene-draft';
import { isProposing, type SceneProposalState } from './use-scene-proposal';
import type { VoicePlayer } from './use-voice-player';

export interface DraftBodyProps {
  source: ProposalSource;
  sentences: readonly DraftSentence[];
  /** The scenes made of these sentences. */
  drafted: readonly DraftScene[];
  /** The name of a recording, by the id of its first sentence. */
  names: ReadonlyMap<string, string>;
  /** The scenes of the story, which stay. */
  existing: readonly StoryboardScene[];
  sceneDraft: SceneDraftState;
  /** Left out: no scenes are proposed. */
  proposal?: SceneProposalState;
  player: VoicePlayer;
  /** What is shown is being read again. */
  isOutdated: boolean;
  onMake: () => void;
}

/** The new scenes of a page: a model can propose them, the author changes them, and the button at the end makes them. While a proposal is on its way they are locked. */
export function DraftBody({ source, sentences, drafted, names, existing, sceneDraft, proposal, player, isOutdated, onMake }: DraftBodyProps) {
  const isAsking = isProposing(proposal, source);
  const outcome = proposal?.outcome ?? null;
  const proposed = outcome?.for === source && !outcome.isFault ? outcome : null;
  return (
    <>
      {proposal === undefined ? null : <ProposeScenes source={source} sentences={sentences} sceneDraft={sceneDraft} proposal={proposal} />}
      <DraftScenes drafted={drafted} names={names} sceneDraft={isAsking ? { ...sceneDraft, isMaking: true } : sceneDraft} player={player} proposed={proposed} />
      <DraftFooter drafted={drafted} existing={existing} sceneDraft={sceneDraft} isOutdated={isOutdated || isAsking} onMake={onMake} />
    </>
  );
}
