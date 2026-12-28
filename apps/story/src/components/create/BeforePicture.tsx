'use client';

import { Stage } from '../Stage';
import { stageVars } from '../stage-shape';
import type { BaseVersion } from './use-base-version';
import { useVersionName } from './version-name-context';

export interface BeforePictureProps {
  base: Extract<BaseVersion, { status: 'ready' }>;
  frameId: string;
  /** The version shown, for a frame that is new in it. */
  shownId: string;
}

/** The same frame in the version before, over the picture: as large as fits, in its own shape. */
export function BeforePicture({ base, frameId, shownId }: BeforePictureProps) {
  const nameOf = useVersionName();
  const row = base.comparison.rows.find((one) => one.frameId === frameId);
  if (!row?.left) {
    return (
      <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-200">
        <p className="text-sm font-medium text-slate-900">This frame is new in {nameOf(shownId)}.</p>
      </div>
    );
  }
  const { project } = base.board;
  return (
    <div className="absolute inset-0 z-30 bg-slate-200">
      <div className="before-room absolute inset-0">
        <div role="img" aria-label={`Before, ${nameOf(base.versionId)}: Frame ${row.label} ${row.title}`} className="before-picture" style={stageVars(project.frame)}>
          <Stage project={project} timeSeconds={row.left.seconds} wholeText />
        </div>
      </div>
      <p className="absolute top-2 left-2 rounded bg-slate-900 px-2 py-0.5 text-xs text-white">
        Before · {nameOf(base.versionId)}
        {row.change === 'same' && ' · no change'}
      </p>
    </div>
  );
}
