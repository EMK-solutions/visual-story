'use client';

import { useMemo } from 'react';
import { isPortrait } from '../stage-shape';
import type { CompareSide } from './storyboard-compare';
import { compareVariants } from './compare-variants';
import { frameGrid } from './frame-grid';
import { FrameStill } from './FrameStill';
import type { SceneView } from './storyboard-view';

export interface VariantComparisonProps {
  /** With the name of its variant. */
  left: CompareSide & { name: string; versionName: string };
  right: CompareSide & { name: string; versionName: string };
}

/** The key frames of a scene in one variant. */
function Frames({ scene, side }: { scene: SceneView | null; side: VariantComparisonProps['left'] }) {
  if (scene === null) return <p className="flex items-center justify-center rounded-md border border-dashed border-slate-300 p-4 text-xs text-slate-600">{`Not in "${side.name}"`}</p>;
  return (
    <ol aria-label={side.name} className={`${frameGrid(isPortrait(side.project.frame))} content-start`}>
      {scene.frames.map((frame) => (
        <li key={frame.snapshotId} className="space-y-1">
          <FrameStill project={side.project} seconds={frame.seconds} label={`${side.name}: Frame ${frame.label} ${frame.title}`} />
          <p className="text-xs text-slate-700">{`${frame.label} ${frame.title}`}</p>
        </li>
      ))}
    </ol>
  );
}

/** Two variants scene by scene, each in its own shape. Their pictures are made independently, so nothing is called changed. */
export function VariantComparison({ left, right }: VariantComparisonProps) {
  const scenes = useMemo(() => compareVariants(left, right), [left, right]);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-6 text-sm font-semibold text-slate-900">
        <p className="wrap-anywhere">{`${left.name} · ${left.versionName}`}</p>
        <p className="wrap-anywhere">{`${right.name} · ${right.versionName} (shown)`}</p>
      </div>
      <ol aria-label="Compared scenes" className="divide-y divide-slate-200">
        {scenes.map(({ key, label, left: before, right: after }) => (
          <li key={key} className="space-y-2 py-3">
            <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
            <div className="grid grid-cols-2 gap-6">
              <Frames scene={before} side={left} />
              <Frames scene={after} side={right} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
