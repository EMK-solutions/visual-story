'use client';

import { useMemo } from 'react';
import type { StoryboardSettings, StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { ApplyNewLook } from './ApplyNewLook';
import { shapeChangeOf } from './change-words';
import { CreatePanel } from './CreatePanel';
import { CreateScenes } from './CreateScenes';
import { keptLookChange, newLookOffer } from './new-look';
import { nothingTickedLine, outlookLines } from './outlook-words';
import { runOutlook } from './scene-ticks';
import { isStyleOrPaceNew } from '@/lib/version-look';
import type { ScenesAsk } from './studio-api';
import { STEP_SCROLL } from './studio-steps';
import { isRunning, type CreateRun } from './use-create-run';
import { useCreateScenes, type CreateScenesInput } from './use-create-scenes';
import type { EstimatesState } from './use-estimates';
import type { NewLook } from './use-new-look';
import { useScenesEstimate } from './use-scenes-estimate';

export interface CreateStepProps extends Omit<CreateScenesInput, 'format'> {
  editionId: string;
  settings: StoryboardSettings;
  /** The newest version; null: there is none. */
  newestId: string | null;
  /** The newest one that is no animated draft; null: there is none. */
  newestStoryboard: StoryboardVersion | null;
  onScript: () => void;
  /** Saves the last changes: the server estimates what is stored. */
  flush: () => Promise<void>;
  /** Of the whole story, for the animated draft. */
  estimates: EstimatesState;
  run: CreateRun;
  newLook: NewLook;
}

/** Step 3: the scenes with what there is of each, and beside them the create action for the ticked ones and the run as it goes. */
export function CreateStep({ editionId, settings, newestId, newestStoryboard, onScript, flush, estimates, run, newLook, ...input }: CreateStepProps) {
  const { storyboardId, version } = input;
  const list = useCreateScenes({ ...input, format: settings.format });
  const { rows, ticked, removed, isKnown } = list;
  const baseId = version?.id ?? null;
  // One in another shape could not keep its key frames either.
  const keepsInstead = newestStoryboard !== null && shapeChangeOf(newestStoryboard, settings.format) === null ? newestStoryboard.id : null;
  const draft = useMemo(() => (version !== null && versionKind(version) === 'animated' ? { id: version.id, keepsInstead } : null), [version, keepsInstead]);
  const outlook = useMemo(
    () => runOutlook(rows, ticked, removed, version === null ? null : shapeChangeOf(version, settings.format), draft),
    [rows, ticked, removed, version, settings.format, draft],
  );
  const ask: ScenesAsk | null = ticked.length === 0 ? null : { sceneIds: outlook.sceneIds, basedOn: baseId };
  const estimate = useScenesEstimate(storyboardId, editionId, ask, flush);
  const { board } = list;
  const base = useMemo(
    () => (version === null || board === null || !isKnown ? null : { id: version.id, newestId: newestId ?? version.id, isStyleOrPaceNew: isStyleOrPaceNew(settings, version), newLook: keptLookChange(settings, board) }),
    [version, board, isKnown, newestId, settings],
  );
  const offer = useMemo(() => (board === null ? null : newLookOffer(settings, board)), [settings, board]);
  const create = () => {
    if (ask !== null) void run.startScenes(ask, estimate.status === 'ready' ? estimate.answer.estimate?.seconds?.one : undefined);
  };
  return (
    <div className="relative flex flex-col gap-3.5 pb-1 min-[56.25rem]:flex-row review-wide:h-full review-wide:min-h-0">
      <div className={`${STEP_SCROLL} min-w-0 min-[56.25rem]:flex-1`}>
        <div className="mx-auto w-full max-w-[56rem] pt-2">
          <CreateScenes list={list} onScript={onScript} />
        </div>
      </div>
      <CreatePanel
        settings={settings}
        newLook={<ApplyNewLook offer={offer} newLook={newLook} shownId={baseId} isOff={isRunning(run)} />}
        isApplyingLook={newLook.state.kind === 'applying'}
        hasScenes={rows.length > 0}
        tickedCount={ticked.length}
        nothingTicked={list.status === 'loading' ? null : nothingTickedLine(rows)}
        outlook={outlookLines(outlook, base)}
        estimate={estimate}
        estimates={estimates}
        run={run}
        onCreate={create}
      />
    </div>
  );
}
