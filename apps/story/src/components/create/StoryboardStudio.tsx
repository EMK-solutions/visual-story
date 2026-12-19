'use client';

import { useEffect, useState } from 'react';
import { StoryboardList } from './StoryboardList';
import { StudioEditor } from './StudioEditor';
import { studioUrl, type OpenStep } from './studio-steps';

export interface StoryboardStudioProps {
  initialId: string | null;
  initialStep: OpenStep;
}

interface View {
  id: string | null;
  step: OpenStep;
}

/** The studio's page: the list of storyboards, or one open storyboard. The URL follows without history entries. */
export function StoryboardStudio({ initialId, initialStep }: StoryboardStudioProps) {
  const [view, setView] = useState<View>({ id: initialId, step: initialStep });

  useEffect(() => {
    window.history.replaceState(null, '', studioUrl(view.id, view.step));
  }, [view]);

  return (
    <div className="mx-auto max-w-5xl p-6">
      {view.id === null ? (
        <StoryboardList onOpen={(id) => setView({ id, step: 1 })} onCreated={(doc) => setView({ id: doc.id, step: 1 })} />
      ) : (
        <StudioEditor key={view.id} id={view.id} step={view.step} onStep={(step) => setView({ ...view, step })} onClose={() => setView({ id: null, step: 1 })} />
      )}
    </div>
  );
}
