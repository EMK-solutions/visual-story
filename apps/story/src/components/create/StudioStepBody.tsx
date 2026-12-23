'use client';

import type { StoryboardDoc, StoryboardScene, StoryboardSettings } from '@/lib/storyboard-doc';
import { BriefStep } from './BriefStep';
import { CreateStep } from './CreateStep';
import { ScenesStep } from './ScenesStep';
import type { StudioStep } from './studio-steps';
import type { EstimatesState } from './use-estimates';
import type { ScriptPlace } from './use-script-place';
import type { StoryboardState } from './use-storyboard';
import type { StudioVersions } from './use-studio-versions';

export interface StudioStepBodyProps extends Pick<StoryboardState, 'change' | 'flush'> {
  step: StudioStep;
  doc: StoryboardDoc;
  editionId: string;
  place: ScriptPlace;
  versions: StudioVersions;
  /** Of the whole story. */
  estimates: EstimatesState;
  onStep: (step: StudioStep) => void;
}

/** The content of steps 1 to 3; their edits go into the local document. */
export function StudioStepBody({ step, doc, editionId, change, flush, place, versions, estimates, onStep }: StudioStepBodyProps) {
  if (step === 1) {
    const update = (next: (settings: StoryboardSettings) => StoryboardSettings): void => change((edit) => ({ ...edit, settings: next(edit.settings) }));
    return <BriefStep settings={doc.settings} update={update} />;
  }
  if (step === 2) {
    const update = (next: (scenes: StoryboardScene[]) => StoryboardScene[]): void => change((edit) => ({ ...edit, scenes: next(edit.scenes) }));
    return <ScenesStep scenes={doc.scenes} update={update} format={doc.settings.format} name={doc.name} rename={(name) => change((edit) => ({ ...edit, name }))} place={place} />;
  }
  if (step !== 3) return null;
  return (
    <CreateStep
      storyboardId={doc.id}
      editionId={editionId}
      settings={doc.settings}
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
