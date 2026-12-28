'use client';

import type { StoryboardDoc, StoryboardScene, StoryboardSettings } from '@/lib/storyboard-doc';
import { BriefStep } from './BriefStep';
import { CreateStep } from './CreateStep';
import { adaptedWords, hasSeveral } from './edition-words';
import { ScenesStep } from './ScenesStep';
import type { StudioStep } from './studio-steps';
import type { EstimatesState } from './use-estimates';
import type { ScriptPlace } from './use-script-place';
import type { StoryboardState } from './use-storyboard';
import type { RecordingsState } from './use-recordings';
import type { SceneDraftState } from './use-scene-draft';
import type { SceneProposalState } from './use-scene-proposal';
import type { StoryVoiceState } from './use-story-voice';
import type { SplitDraftState } from './use-split-draft';
import type { StudioVersions } from './use-studio-versions';
import type { WorkspaceEditions } from './use-workspace-editions';

export interface StudioStepBodyProps extends Pick<StoryboardState, 'change' | 'flush'> {
  step: StudioStep;
  doc: StoryboardDoc;
  editionId: string;
  variants: WorkspaceEditions;
  place: ScriptPlace;
  versions: StudioVersions;
  /** Of the whole story. */
  estimates: EstimatesState;
  /** Of the whole story, shared by all variants. */
  voice: StoryVoiceState;
  recordings: RecordingsState;
  /** Scenes from recordings before they are in the script. */
  sceneDraft: SceneDraftState;
  /** Scenes from a pasted script before they are in the script. */
  splitDraft: SplitDraftState;
  proposal: SceneProposalState;
  onStep: (step: StudioStep) => void;
}

/** The content of steps 1 to 3; their edits go into the local document. */
export function StudioStepBody({ step, doc, editionId, change, flush, variants, place, versions, estimates, voice, recordings, sceneDraft, splitDraft, proposal, onStep }: StudioStepBodyProps) {
  if (step === 1) {
    const update = (next: (settings: StoryboardSettings) => StoryboardSettings): void => change((edit) => ({ ...edit, settings: next(edit.settings) }));
    return <BriefStep settings={doc.settings} update={update} variants={hasSeveral(variants.editions) ? { ...variants, editionId } : null} />;
  }
  if (step === 2) {
    const update = (next: (scenes: StoryboardScene[]) => StoryboardScene[]): void => change((edit) => ({ ...edit, scenes: next(edit.scenes) }));
    return <ScenesStep scenes={doc.scenes} update={update} format={doc.settings.format} name={doc.name} rename={(name) => change((edit) => ({ ...edit, name }))} place={place} storyboardId={doc.id} voice={voice} recordings={recordings} sceneDraft={sceneDraft} splitDraft={splitDraft} proposal={proposal} />;
  }
  if (step !== 3) return null;
  return (
    <CreateStep
      storyboardId={doc.id}
      editionId={editionId}
      settings={doc.settings}
      versions={doc.versions}
      adapts={adaptedWords(variants.editions, editionId)}
      scenes={doc.scenes}
      notes={doc.notes}
      approvals={doc.approvals}
      version={versions.base}
      newestId={versions.newestId}
      choice={versions.tickChoice}
      onChoice={versions.setTickChoice}
      flush={flush}
      onScript={() => onStep(2)}
      estimates={estimates}
      run={versions.run}
      newLook={versions.newLook}
    />
  );
}
