'use client';

import type { Project } from '@visual-flow/story-core';
import { CHANGE_MARKS } from './change-marks';
import { FrameStill } from './FrameStill';
import type { CompareRow as CompareRowData } from './storyboard-compare';
import type { FrameView } from './storyboard-view';
import { useVersionName } from './version-name-context';

export interface CompareRowProps {
  row: CompareRowData;
  left: { id: string; project: Project };
  right: { id: string; project: Project };
}

function Side({ frame, project, versionId, prefix }: { frame: FrameView | null; project: Project; versionId: string; prefix: string }) {
  const nameOf = useVersionName();
  if (frame === null) return <p className="flex items-center justify-center rounded-md border border-dashed border-slate-300 p-4 text-xs text-slate-500">Not in {nameOf(versionId)}</p>;
  // As high as its picture, not as the row: beside a tall one a wide picture keeps its round corners.
  return (
    <div>
      <FrameStill project={project} seconds={frame.seconds} label={`${prefix}: Frame ${frame.label} ${frame.title}`} />
    </div>
  );
}

/** One key frame of *Compare*: before and after side by side, what kind of change, and what changed. */
export function CompareRow({ row, left, right }: CompareRowProps) {
  const mark = CHANGE_MARKS[row.change];
  return (
    <li data-change={row.change} className="grid grid-cols-[2fr_2fr_1fr] gap-4 py-3 text-sm text-slate-800">
      <Side frame={row.left} project={left.project} versionId={left.id} prefix="Before" />
      <Side frame={row.right} project={right.project} versionId={right.id} prefix="After" />
      <div className="space-y-1">
        <p className="font-medium text-slate-900">
          {row.label} {row.title}
        </p>
        <p>
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${mark.className}`}>{mark.text}</span>
        </p>
        {row.lines.length > 0 && (
          <ul className="space-y-0.5 text-xs text-slate-600">
            {row.lines.map((line, index) => (
              // Two lines can read alike (two elements with the same name).
              <li key={index}>{line}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
