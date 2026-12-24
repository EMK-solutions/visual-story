'use client';

import { StudioWorkspace, type OpenEdition } from './StudioWorkspace';
import { NARROW_PAGE, type StudioStep } from './studio-steps';
import { useStoryboard } from './use-storyboard';

export interface StudioEditorProps {
  id: string;
  /** Null: the first variant. */
  editionId: string | null;
  /** Opened from another variant: the focus goes to the menu of variants. */
  isSwitched?: boolean;
  startSceneId?: string | null;
  step: StudioStep;
  onStep: (step: StudioStep) => void;
  onEdition: OpenEdition;
  onClose: () => void;
}

const BUTTON = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50';

/** One open storyboard: loads it, then shows the workspace; says so when it is missing or cannot be read. */
export function StudioEditor({ id, editionId: wanted, isSwitched = false, startSceneId = null, step, onStep, onEdition, onClose }: StudioEditorProps) {
  const state = useStoryboard(id, wanted);
  const { doc, editionId, loadError, retry } = state;

  if (loadError !== null) {
    return (
      <div className={`${NARROW_PAGE} space-y-3`}>
        <p className="text-sm text-slate-700">{loadError === 'missing' ? (wanted === null ? 'No such storyboard.' : 'No such storyboard or variant.') : loadError}</p>
        <div className="flex gap-2">
          {loadError !== 'missing' && (
            <button type="button" className={BUTTON} onClick={retry}>
              Try again
            </button>
          )}
          <button type="button" className={BUTTON} onClick={onClose}>
            All storyboards
          </button>
        </div>
      </div>
    );
  }
  if (doc === null || editionId === null) {
    return (
      <div className={NARROW_PAGE}>
        <p className="text-sm text-slate-500">Loading the storyboard…</p>
      </div>
    );
  }
  return <StudioWorkspace doc={doc} editionId={editionId} isSwitched={isSwitched} startSceneId={startSceneId} state={state} step={step} onStep={onStep} onEdition={onEdition} onClose={onClose} />;
}
