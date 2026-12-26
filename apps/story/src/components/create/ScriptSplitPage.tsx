'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { draftScenes } from '@/lib/scene-draft';
import type { StoryboardScene } from '@/lib/storyboard-doc';
import { DraftBody } from './DraftBody';
import { PAGE_BUTTON } from './page-field';
import type { SceneProposalState } from './use-scene-proposal';
import type { SplitDraftState } from './use-split-draft';

export interface ScriptSplitPageProps {
  /** Those of the story; the new ones come after them. */
  scenes: readonly StoryboardScene[];
  splitDraft: SplitDraftState;
  /** Left out: no scenes are proposed. */
  proposal?: SceneProposalState;
  /** *Back*: to the box with the script. */
  onClose: () => void;
  /** The first of the new scenes, and how many there are. */
  onMade: (sceneId: string, count: number) => void;
}

/** In the place of the scene: a pasted script without scene titles, which the author divides into scenes. */
export function ScriptSplitPage({ scenes, splitDraft, proposal, onClose, onMade }: ScriptSplitPageProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { sentences, draft } = splitDraft;
  const drafted = useMemo(() => draftScenes(sentences, draft), [sentences, draft]);

  // Opened by its button: the focus follows.
  useLayoutEffect(() => heading.current?.focus(), []);

  const make = async (): Promise<void> => {
    const sceneId = await splitDraft.make(drafted);
    if (sceneId !== null) onMade(sceneId, drafted.length);
  };
  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <div className="flex min-h-11 items-center gap-3">
        <h2 ref={heading} tabIndex={-1} className="rounded text-2xl font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-slate-500">
          Scenes from your script
        </h2>
        <button type="button" onClick={onClose} className={`${PAGE_BUTTON} ml-auto`}>
          Back
        </button>
      </div>
      <DraftBody source="script" sentences={sentences} drafted={drafted} existing={scenes} sceneDraft={splitDraft} proposal={proposal} isOutdated={false} onMake={() => void make()} />
    </div>
  );
}
