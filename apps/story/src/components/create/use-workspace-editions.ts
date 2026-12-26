'use client';

import { useMemo } from 'react';
import type { EditionSummary } from '@/lib/story-editions';
import type { StoryboardDoc } from '@/lib/storyboard-doc';
import { withOpenEdition } from './edition-words';
import type { StudioStep } from './studio-steps';
import { isRunning } from './use-create-run';
import { useEditions, type EditionActions, type EditionsOptions } from './use-editions';
import type { StoryboardState } from './use-storyboard';
import type { StudioVersions } from './use-studio-versions';

const RUN_UNDER_WAY = 'A run is under way. You can open or add another variant when it has finished.';

export interface WorkspaceEditions {
  /** All variants, the open one as it is on the page. */
  editions: readonly EditionSummary[];
  actions: EditionActions;
  blocked: string | null;
}

/** The variants for the workspace: the open one follows the page, and none is left during a run or a new look. */
export function useWorkspaceEditions(doc: StoryboardDoc, editionId: string, state: StoryboardState, step: StudioStep, { run, newLook }: StudioVersions, { mayLeave, onOpen }: Pick<EditionsOptions, 'mayLeave' | 'onOpen'>): WorkspaceEditions {
  const { flush, hasUnsaved, setEditions } = state;
  const editions = useMemo(() => withOpenEdition(state.editions, editionId, doc), [state.editions, editionId, doc]);
  const blocked = isRunning(run) || newLook.state.kind === 'applying' ? RUN_UNDER_WAY : null;
  const actions = useEditions({ storyboardId: doc.id, step, editions, setEditions, flush, hasUnsaved, blocked, mayLeave, onOpen });
  return { editions, actions, blocked };
}
