'use client';

import type { StoryboardVersion } from '@/lib/storyboard-doc';
import { CreateProgress } from './CreateProgress';
import type { CreateOutcome } from './create-outcome';

export interface ReviewStepProps {
  storyboardId: string;
  versions: readonly StoryboardVersion[];
  currentVersionId: string | null;
  /** The version shown. */
  versionId: string;
  onView: (versionId: string) => void;
  /** What the last create run did, shown above the version until hidden. */
  outcome: CreateOutcome | null;
  onHideOutcome: () => void;
}

/** Step 4: a kept version. A placeholder until P4.3 draws the storyboard. */
export function ReviewStep({ versionId, outcome, onHideOutcome }: ReviewStepProps) {
  return (
    <div className="space-y-4">
      {outcome !== null && <CreateProgress state={{ kind: 'done', mode: outcome.mode, outcome }} sceneTitles={[]} estimateSeconds={null} onHide={onHideOutcome} />}
      <p className="text-sm text-slate-700">Version {versionId}</p>
    </div>
  );
}
