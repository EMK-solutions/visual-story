'use client';

import { useEffect, useState } from 'react';
import { StoryboardList } from './StoryboardList';
import { StudioEditor } from './StudioEditor';
import { NARROW_PAGE, studioUrl, type StudioStep } from './studio-steps';

export interface StoryboardStudioProps {
  initialId: string | null;
  /** Null: the first variant. */
  initialEditionId?: string | null;
  initialStep: StudioStep;
}

interface View {
  id: string | null;
  editionId: string | null;
  step: StudioStep;
  /** Opened from another variant. */
  isSwitched?: boolean;
  /** The scene the author was at in that variant; the variants share their scenes. */
  sceneId?: string | null;
}

/** The studio's page: the list of storyboards, or one open storyboard. The URL follows without history entries. */
export function StoryboardStudio({ initialId, initialEditionId = null, initialStep }: StoryboardStudioProps) {
  const [view, setView] = useState<View>({ id: initialId, editionId: initialEditionId, step: initialStep });

  useEffect(() => {
    window.history.replaceState(null, '', studioUrl(view.id, view.step, view.editionId));
  }, [view]);

  if (view.id === null) {
    return (
      <div className={NARROW_PAGE}>
        <StoryboardList onOpen={(id) => setView({ id, editionId: null, step: 1 })} onCreated={(doc) => setView({ id: doc.id, editionId: null, step: 1 })} />
      </div>
    );
  }
  return (
    <StudioEditor
      // Another variant has its own versions, run and ticks: nothing of the one before may stay.
      key={`${view.id}/${view.editionId}`}
      id={view.id}
      editionId={view.editionId}
      isSwitched={view.isSwitched === true}
      startSceneId={view.sceneId ?? null}
      step={view.step}
      onStep={(step) => setView((current) => ({ ...current, step, isSwitched: false }))}
      onEdition={(editionId, step, sceneId) => setView((current) => ({ ...current, editionId, sceneId, step: step ?? current.step, isSwitched: true }))}
      onClose={() => setView({ id: null, editionId: null, step: 1 })}
    />
  );
}
