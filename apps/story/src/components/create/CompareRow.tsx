'use client';

import type { KeyFrameChangeKind, Project } from '@visual-flow/story-core';
import { FrameStill } from './FrameStill';
import type { CompareRow as CompareRowData } from './storyboard-compare';
import type { FrameView } from './storyboard-view';

export interface CompareRowProps {
  row: CompareRowData;
  left: { id: string; project: Project };
  right: { id: string; project: Project };
}

const MARKS: Record<KeyFrameChangeKind, { text: string; className: string }> = {
  changed: { text: 'Changed', className: 'bg-amber-100 text-amber-900' },
  same: { text: 'Same', className: 'bg-slate-100 text-slate-700' },
  new: { text: 'New', className: 'bg-emerald-100 text-emerald-900' },
  gone: { text: 'Gone', className: 'bg-rose-100 text-rose-900' },
};

function Side({ frame, project, versionId, prefix }: { frame: FrameView | null; project: Project; versionId: string; prefix: string }) {
  if (frame === null) return <p className="flex items-center justify-center rounded-md border border-dashed border-slate-300 p-4 text-xs text-slate-500">Not in {versionId}</p>;
  return <FrameStill project={project} seconds={frame.seconds} label={`${prefix}: Frame ${frame.label} ${frame.title}`} />;
}

/** One key frame of *Compare*: before and after side by side, what kind of change, and what changed. */
export function CompareRow({ row, left, right }: CompareRowProps) {
  const mark = MARKS[row.change];
  return (
    <li data-snapshot-id={row.frameId} data-change={row.change} className="grid grid-cols-[2fr_2fr_1fr] gap-4 py-3 text-sm text-slate-800">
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
