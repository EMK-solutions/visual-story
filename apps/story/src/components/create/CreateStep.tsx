'use client';

import { useMemo } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { ApplyNewLook } from './ApplyNewLook';
import { shapeChangeOf } from './change-words';
import { CreatePanel } from './CreatePanel';
import { CreateScenes } from './CreateScenes';
import { keptLookChange, newLookOffer } from './new-look';
import { nothingTickedLine, outlookLines } from './outlook-words';
import { runOutlook } from './scene-ticks';
import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { keptStyles } from './kept-style';
import { useVersionName } from './version-name-context';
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
  /** All of the variant, oldest first. */
  versions: readonly StoryboardVersion[];
  /** What its key frames are made from when it adapts another variant; null: from the script alone. */
  adapts: string | null;
  /** The newest version; null: there is none. */
  newestId: string | null;
  onScript: () => void;
  /** Saves the last changes: the server estimates what is stored. */
  flush: () => Promise<void>;
  /** Of the whole story, for the animated draft. */
  estimates: EstimatesState;
  run: CreateRun;
  newLook: NewLook;
}

/** Step 3: the scenes with what there is of each, and beside them the create action for the ticked ones and the run as it goes. */
export function CreateStep({ editionId, settings, versions, adapts, newestId, onScript, flush, estimates, run, newLook, ...input }: CreateStepProps) {
  const { storyboardId, version } = input;
  const list = useCreateScenes({ ...input, format: settings.format });
  const { rows, ticked, removed, isKnown } = list;
  const baseId = version?.id ?? null;
  // What is made is what the version shown holds (ADR-022).
  const isDraft = version !== null && versionKind(version) === 'animated';
  const outlook = useMemo(
    () => runOutlook(rows, ticked, removed, version === null ? null : shapeChangeOf(version, settings.format)),
    [rows, ticked, removed, version, settings.format],
  );
  const ask: ScenesAsk | null = ticked.length === 0 ? null : { mode: isDraft ? 'animated' : 'key-frames', sceneIds: outlook.sceneIds, basedOn: baseId };
  const estimate = useScenesEstimate(storyboardId, editionId, ask, flush);
  const { board } = list;
  const nameOf = useVersionName();
  const base = useMemo(
    () => (version === null || board === null || !isKnown ? null : { id: nameOf(version.id), isDraft, newestId: nameOf(newestId ?? version.id), keptStyles: keptStyles(settings, versions, version, rows.filter((row) => !ticked.includes(row))), newLook: keptLookChange(settings, board) }),
    [version, versions, nameOf, isDraft, board, isKnown, newestId, settings, rows, ticked],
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
        adapts={adapts}
        isDraft={isDraft}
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
