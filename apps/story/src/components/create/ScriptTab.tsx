'use client';

import { SceneChangePart } from './SceneChangePart';
import type { SceneChange } from './scene-change';
import type { FrameView } from './storyboard-view';

export interface ScriptTabProps {
  /** All key frames in story order. */
  frames: readonly FrameView[];
  frame: FrameView;
  /** What changed in the script of its scene; null: nothing. */
  change: SceneChange | null;
}

/** The words of one frame under a heading. */
function Words({ heading, frame, isAside }: { heading: string; frame: FrameView; isAside: boolean }) {
  return (
    <section aria-label={heading} className={`space-y-1 text-sm ${isAside ? 'text-slate-500' : 'text-slate-900'}`}>
      <h3 className="text-xs font-semibold text-slate-700">{heading}</h3>
      {frame.segments.length === 0 ? (
        <p>No words on this frame.</p>
      ) : (
        <ol className="space-y-1">
          {frame.segments.map((segment) => (
            <li key={segment.number}>
              <span className="text-xs text-slate-500">s{segment.number}</span> {segment.text}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** The *Script* tab: what changed in the scene, then the words before, on and after the frame shown. */
export function ScriptTab({ frames, frame, change }: ScriptTabProps) {
  const index = frames.findIndex((one) => one.snapshotId === frame.snapshotId);
  const before = frames[index - 1];
  const after = frames[index + 1];
  return (
    <div className="space-y-3">
      {change && <SceneChangePart change={change} />}
      {before && <Words heading="Before" frame={before} isAside />}
      <Words heading="On this frame" frame={frame} isAside={false} />
      {after && <Words heading="After" frame={after} isAside />}
    </div>
  );
}
