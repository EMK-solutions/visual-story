'use client';

import { useMemo } from 'react';
import type { StoryboardSettings } from '@/lib/storyboard-doc';
import { CreatePanel } from './CreatePanel';
import { CreateScenes } from './CreateScenes';
import { nothingTickedLine, outlookLines } from './outlook-words';
import { isStyleOrPaceNew, runOutlook } from './scene-ticks';
import type { ScenesAsk } from './studio-api';
import { STEP_SCROLL } from './studio-steps';
import type { CreateRun } from './use-create-run';
import { useCreateScenes, type CreateScenesInput } from './use-create-scenes';
import type { EstimatesState } from './use-estimates';
import { useScenesEstimate } from './use-scenes-estimate';

export interface CreateStepProps extends CreateScenesInput {
  settings: StoryboardSettings;
  onScript: () => void;
  /** Saves the last changes: the server estimates what is stored. */
  flush: () => Promise<void>;
  /** Of the whole story, for the animated draft. */
  estimates: EstimatesState;
  run: CreateRun;
}

/** Step 3: the scenes with what there is of each, and beside them the create action for the ticked ones and the run as it goes. */
export function CreateStep({ settings, onScript, flush, estimates, run, ...input }: CreateStepProps) {
  const { storyboardId, version } = input;
  const list = useCreateScenes(input);
  const { rows, ticked, removed, isKnown } = list;
  const baseId = version?.id ?? null;
  const outlook = useMemo(() => runOutlook(rows, ticked, removed), [rows, ticked, removed]);
  const ask: ScenesAsk | null = ticked.length === 0 ? null : { sceneIds: outlook.sceneIds, basedOn: baseId };
  const estimate = useScenesEstimate(storyboardId, ask, flush);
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
        hasScenes={rows.length > 0}
        tickedCount={ticked.length}
        nothingTicked={list.status === 'loading' ? null : nothingTickedLine(rows)}
        outlook={outlookLines(outlook, isKnown ? baseId : null, version !== null && isStyleOrPaceNew(settings, version))}
        estimate={estimate}
        estimates={estimates}
        run={run}
        onCreate={create}
      />
    </div>
  );
}
