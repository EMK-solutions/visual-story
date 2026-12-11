'use client';

import { keySnapshotGroups, stopTime, type OutlineScene, type Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { InterimSnapshots } from './InterimSnapshots';
import { frameKey, frameStatus, summarise, type FrameRef, type FrameReview, type SectionReview, type StoryReview } from './review';
import { STATUS_LOOK, StoryboardFrame } from './StoryboardFrame';

interface StoryboardSectionProps {
  project: Project;
  index: number;
  scene: OutlineScene;
  lines: Record<string, string>;
  hash: string | undefined;
  review: StoryReview;
  /** Fold every interim snapshot list open. */
  showInterim: boolean;
  /** Entries to set (an entry) or clear (null, by key); omitted on a read-only board. */
  onReview?: (changes: { key: FrameRef; entry: FrameReview | null }[]) => void;
}

/** One section of the storyboard: its key snapshots, each with its review and the interim snapshots leading to it. */
export function StoryboardSection({ project, index, scene, lines, hash, review, showInterim, onReview }: StoryboardSectionProps) {
  const groups = keySnapshotGroups(scene);
  const entries = groups.map((_, frameIndex) => review.frames[frameKey(scene.title, frameIndex + 1)]);
  const statuses = entries.map((entry) => frameStatus(entry, hash));
  const summary = STATUS_LOOK[summarise(statuses)];
  const legacy: SectionReview | undefined = review.sections[scene.title];

  const entryFor = (ref: FrameRef, line: string, verdict: FrameReview['verdict'], note: string): FrameReview | null => {
    if (!hash) return null;
    return { ...ref, line, verdict, hash, ...(note.trim() ? { note: note.trim() } : {}) };
  };
  const keyLine = (frame: number) => {
    const group = groups[frame - 1];
    return group ? (lines[group.key.beatId] ?? '') : '';
  };

  const approveRest = () => {
    if (!onReview) return;
    const changes = statuses.flatMap((status, frameIndex) => {
      if (status === 'approved' || status === 'changes') return [];
      const key = { section: scene.title, frame: frameIndex + 1 };
      const entry = entryFor(key, keyLine(key.frame), 'approved', '');
      return entry ? [{ key, entry }] : [];
    });
    if (changes.length > 0) onReview(changes);
  };

  return (
    <section data-testid="storyboard-section" className="storyboard-section flex flex-col gap-4 rounded-lg bg-white p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-base font-semibold">
          {index + 1}. {scene.title}
        </h2>
        <span className={`rounded-full px-2 py-0.5 text-xs ${summary.className}`}>{summary.label}</span>
        <span className="text-xs text-slate-500">
          {statuses.filter((status) => status === 'approved').length} of {groups.length} key snapshots approved ·{' '}
          {(scene.endSeconds - scene.startSeconds).toFixed(1)} s
        </span>
        {onReview && hash && statuses.some((status) => status === 'unreviewed' || status === 'changed') ? (
          <button type="button" onClick={approveRest} className="no-print ml-auto rounded-md bg-white px-3 py-1 text-sm text-emerald-800 ring-1 ring-emerald-700">
            Approve the rest
          </button>
        ) : null}
        {legacy?.note ? <span className="text-xs text-slate-500">Earlier section note: {legacy.note}</span> : null}
      </header>
      <ol className="storyboard-frames flex flex-col gap-6">
        {groups.map((group, frameIndex) => {
          const frame = frameIndex + 1;
          const label = `${index + 1}.${frame}`;
          const key = { section: scene.title, frame };
          const notes = Object.fromEntries(
            group.interim.map((_, stepIndex) => [stepIndex + 1, review.frames[frameKey(scene.title, frame, stepIndex + 1)]]),
          );
          return (
            <StoryboardFrame
              key={group.key.beatId}
              label={label}
              line={lines[group.key.beatId] ?? ''}
              joined={group.key.joined}
              status={statuses[frameIndex] ?? 'unreviewed'}
              entry={entries[frameIndex]}
              {...(onReview && hash
                ? {
                    onReview: (verdict: FrameReview['verdict'] | null, note: string) =>
                      onReview([{ key, entry: verdict ? entryFor(key, keyLine(frame), verdict, note) : null }]),
                  }
                : {})}
              after={
                group.interim.length > 0 ? (
                  <InterimSnapshots
                    project={project}
                    label={label}
                    beats={group.interim}
                    lines={lines}
                    notes={notes}
                    expandAll={showInterim}
                    {...(onReview && hash
                      ? {
                          onNote: (step: number, note: string) => {
                            const beat = group.interim[step - 1];
                            const ref = { ...key, step };
                            onReview([{ key: ref, entry: note.trim() ? entryFor(ref, beat ? (lines[beat.beatId] ?? '') : '', 'changes', note) : null }]);
                          },
                        }
                      : {})}
                  />
                ) : null
              }
            >
              <Stage project={project} timeSeconds={stopTime(group.key)} wholeText />
            </StoryboardFrame>
          );
        })}
      </ol>
    </section>
  );
}
