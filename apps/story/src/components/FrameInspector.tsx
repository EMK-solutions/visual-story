'use client';

import { useMemo } from 'react';
import type { Project } from '@visual-flow/story-core';
import { shownElements, type FrameOrigin } from '@/lib/frame-origins';
import { FontPicker, type FontChoice } from './FontPicker';
import { FrameDetails } from './FrameDetails';
import { TextEditPart, type TextEditView } from './TextEditPart';
import { TextFitPart, type TextFitView } from './TextFitPart';

/**
 * How the current key frame was made: layouts or free, which elements are the engine's and which the model's own, and its
 * source as JSON. The parts that change without the project (font, texts, text fit) come first; the rest is `FrameDetails`.
 */
export function FrameInspector({
  project,
  snapshotId,
  origin,
  font,
  fit,
  texts,
}: {
  project: Project;
  snapshotId: string | null;
  origin: FrameOrigin | undefined;
  /** When given, a picker of the project font opens the details. */
  font?: FontChoice;
  /** When given, the text fit of this frame: each drawn text against its box. */
  fit?: TextFitView;
  /** When given, the texts of this frame can be edited here; edits stay in this browser. */
  texts?: TextEditView;
}) {
  const shownIds = useMemo(() => (snapshotId === null ? [] : shownElements(project, snapshotId).map((element) => element.id)), [project, snapshotId]);
  if (snapshotId === null || !project.story.snapshots.some((each) => each.id === snapshotId)) return null;
  const known = origin ?? { mode: 'unknown' as const };
  return (
    <details data-testid="frame-inspector" className="rounded-md bg-white px-3 py-2 text-sm">
      <summary className="cursor-pointer select-none">
        <span className="font-medium">How this frame was made</span> <OriginBadge origin={known} />
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        {font ? <FontPicker {...font} /> : null}
        {texts ? <TextEditPart {...texts} shownIds={shownIds} snapshotId={snapshotId} /> : null}
        {fit ? <TextFitPart {...fit} /> : null}
        <FrameDetails project={project} snapshotId={snapshotId} origin={origin} />
      </div>
    </details>
  );
}

function OriginBadge({ origin }: { origin: FrameOrigin }) {
  const [text, style] =
    origin.mode === 'layouts'
      ? [`layout: ${origin.layout}`, 'bg-amber-100 text-amber-900']
      : origin.mode === 'free'
        ? [origin.areas === undefined ? 'free' : `areas: ${origin.areas}`, 'bg-emerald-100 text-emerald-900']
        : ['source unknown', 'bg-slate-100 text-slate-600'];
  return <span className={`ml-1 rounded px-1.5 py-0.5 text-xs ${style}`}>{text}</span>;
}
