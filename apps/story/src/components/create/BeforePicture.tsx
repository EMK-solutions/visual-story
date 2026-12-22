'use client';

import { Stage } from '../Stage';
import type { BaseVersion } from './use-base-version';

export interface BeforePictureProps {
  base: Extract<BaseVersion, { status: 'ready' }>;
  frameId: string;
  /** The version shown, for a frame that is new in it. */
  shownId: string;
}

/** The same frame in the version before, over the picture. */
export function BeforePicture({ base, frameId, shownId }: BeforePictureProps) {
  const row = base.comparison.rows.find((one) => one.frameId === frameId);
  if (!row?.left) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-200">
        <p className="text-sm font-medium text-slate-900">This frame is new in {shownId}.</p>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-30 bg-slate-200">
      <div role="img" aria-label={`Before, ${base.versionId}: Frame ${row.label} ${row.title}`}>
        <Stage project={base.board.project} timeSeconds={row.left.seconds} wholeText />
      </div>
      <p className="absolute top-2 left-2 rounded bg-slate-900 px-2 py-0.5 text-xs text-white">
        Before · {base.versionId}
        {row.change === 'same' && ' · no change'}
      </p>
    </div>
  );
}
