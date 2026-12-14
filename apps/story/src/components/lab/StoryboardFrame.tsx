'use client';

import { useId, useMemo, useState } from 'react';
import { stopTime, type KeySnapshotGroup, type Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import type { FrameSegment } from './beat-lines';
import { FrameCommentBox, FrameCommentList } from './FrameComment';
import { FrameStrip, type CommentMark } from './FrameStrip';
import { frameComments, stripFrames, type FrameComment, type StripFrame } from './frame-strip';
import { frameKey, type FrameReview, type SectionStatus, type StoryReview } from './review';

interface StoryboardFrameProps {
  project: Project;
  group: KeySnapshotGroup;
  /** Section title and 1-based key snapshot number: where the review entries sit. */
  section: string;
  frame: number;
  /** `1.2`: section and key snapshot number. */
  label: string;
  lines: Record<string, string>;
  /** Each beat's numbered speech segments, listed in place of its line; omitted when no picture stays for more than one. */
  segments?: Record<string, FrameSegment[]>;
  status: SectionStatus;
  review: StoryReview;
  /** Set (a verdict) or clear (null) the entry of the key snapshot or of one step; omitted on a read-only board. */
  onReview?: (step: number | undefined, verdict: FrameReview['verdict'] | null, note: string) => void;
}

export const STATUS_LOOK: Record<SectionStatus | 'partial', { label: string; className: string }> = {
  unreviewed: { label: 'Not reviewed', className: 'bg-slate-100 text-slate-600' },
  partial: { label: 'Partly reviewed', className: 'bg-slate-100 text-slate-700' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800' },
  changes: { label: 'Needs changes', className: 'bg-amber-100 text-amber-800' },
  changed: { label: 'Changed since review', className: 'bg-sky-100 text-sky-800' },
};

/**
 * One key snapshot, shown large with its line, its review and a comment box. The
 * interim snapshots leading to it are thumbnails below; choosing one shows it
 * large instead, and the comment box is then about that step.
 */
export function StoryboardFrame({ project, group, section, frame, label, lines, segments, status, review, onReview }: StoryboardFrameProps) {
  const panelId = useId();
  /** The chosen interim step; undefined shows the key snapshot. */
  const [step, setStep] = useState<number | undefined>(undefined);
  /** Unsaved comments by frame label, kept while another frame is shown. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const frames = useMemo(() => stripFrames(group, label), [group, label]);
  const keyIndex = frames.findIndex((item) => !item.step);
  const chosen = frames.findIndex((item) => item.step === step);
  const selected = chosen >= 0 ? chosen : keyIndex;
  const shown = frames[selected];
  if (!shown) return null;

  const entryOf = (item: StripFrame) => review.frames[frameKey(section, frame, item.step)];
  const comments = frameComments(review, section, frame, frames);
  const dropDraft = (item: StripFrame) => setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([other]) => other !== item.label)));
  const markOf = (item: StripFrame): CommentMark | undefined => {
    const saved = entryOf(item)?.note;
    const draft = drafts[item.label];
    if (onReview && draft !== undefined && draft.trim() !== (saved ?? '')) return 'draft';
    return saved ? 'saved' : undefined;
  };
  const save = (item: StripFrame, verdict: FrameReview['verdict'] | null, note: string) => {
    dropDraft(item);
    onReview?.(item.step, verdict, note);
  };
  /** An approval outlives its comment; a change request without one is cleared. */
  const remove = ({ frame: item, entry }: FrameComment) => save(item, entry.verdict === 'approved' ? 'approved' : null, '');
  const look = STATUS_LOOK[status];
  const said = segments?.[shown.beat.beatId] ?? [];

  return (
    <li data-testid="storyboard-frame" data-status={status} className="storyboard-frame flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline gap-2">
        {said.length > 0 ? (
          <div className="flex min-w-0 flex-1 items-baseline gap-2 text-sm text-slate-800">
            <span className="font-semibold text-slate-500">{shown.label}</span>
            <SegmentList segments={said} isJoined={shown.beat.joined} />
          </div>
        ) : (
          <p className="min-w-0 flex-1 text-sm text-slate-800">
            <span className="mr-2 font-semibold text-slate-500">{shown.label}</span>
            {lines[shown.beat.beatId] ?? ''}
            {shown.beat.joined ? <KeptNote /> : null}
          </p>
        )}
        <span className={`rounded-full px-2 py-0.5 text-xs ${look.className}`}>{look.label}</span>
      </div>
      <div
        id={panelId}
        data-testid="storyboard-still"
        {...(frames.length > 1 ? { role: 'tabpanel', 'aria-label': `Frame ${shown.label}` } : {})}
        className="storyboard-still overflow-hidden rounded-md"
      >
        <Stage project={project} timeSeconds={stopTime(shown.beat)} wholeText />
      </div>
      {frames.length > 1 ? (
        <FrameStrip
          project={project}
          frames={frames}
          selected={selected}
          lines={lines}
          marks={Object.fromEntries(frames.map((item) => [item.label, markOf(item)]))}
          panelId={panelId}
          onSelect={(index) => setStep(frames[index]?.step)}
        />
      ) : null}
      {onReview ? (
        <FrameCommentBox
          frame={shown}
          entry={entryOf(shown)}
          text={drafts[shown.label] ?? entryOf(shown)?.note ?? ''}
          onText={(text) => setDrafts((all) => ({ ...all, [shown.label]: text }))}
          onReview={(verdict, note) => save(shown, verdict, note)}
          onShowKey={() => setStep(undefined)}
        />
      ) : null}
      <FrameCommentList comments={comments} onShow={(item) => setStep(item.step)} {...(onReview ? { onRemove: remove } : {})} />
    </li>
  );
}

/** The segments that are said while the frame shows, numbered as in the voice panel. */
function SegmentList({ segments, isJoined }: { segments: readonly FrameSegment[]; isJoined: boolean }) {
  return (
    <ol aria-label="Speech segments" className="flex min-w-0 flex-1 flex-col gap-0.5">
      {segments.map(({ number, text }, index) => (
        <li key={index} className="flex items-baseline gap-2">
          {number === null ? null : <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-400">{number}</span>}
          <span className="min-w-0">
            {text}
            {isJoined && index === segments.length - 1 ? <KeptNote /> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

const KeptNote = () => <span className="text-slate-400"> (kept from the last section)</span>;
