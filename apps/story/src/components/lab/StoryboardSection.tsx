'use client';

import { stopTime, type OutlineScene, type Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';
import { frameKey, frameStatus, summarise, type FrameReview, type SectionReview, type StoryReview } from './review';
import { STATUS_LOOK, StoryboardFrame } from './StoryboardFrame';

interface StoryboardSectionProps {
  project: Project;
  index: number;
  scene: OutlineScene;
  lines: Record<string, string>;
  hash: string | undefined;
  review: StoryReview;
  /** Frame reviews to set (an entry) or clear (null, by key); omitted on a read-only board. */
  onReview?: (changes: { key: { section: string; frame: number }; entry: FrameReview | null }[]) => void;
}

/** One section of the storyboard: its key frames, each with its own review. */
export function StoryboardSection({ project, index, scene, lines, hash, review, onReview }: StoryboardSectionProps) {
  const frames = scene.beats.filter((beat) => beat.kind === 'key');
  const entries = frames.map((_, frameIndex) => review.frames[frameKey(scene.title, frameIndex + 1)]);
  const statuses = entries.map((entry) => frameStatus(entry, hash));
  const summary = STATUS_LOOK[summarise(statuses)];
  const legacy: SectionReview | undefined = review.sections[scene.title];

  const entryFor = (frame: number, verdict: FrameReview['verdict'], note: string): FrameReview | null => {
    if (!hash) return null;
    const beat = frames[frame - 1];
    return {
      section: scene.title,
      frame,
      line: beat ? (lines[beat.beatId] ?? '') : '',
      verdict,
      hash,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
  };

  const approveRest = () => {
    if (!onReview) return;
    const changes = statuses.flatMap((status, frameIndex) => {
      if (status === 'approved' || status === 'changes') return [];
      const entry = entryFor(frameIndex + 1, 'approved', '');
      return entry ? [{ key: { section: scene.title, frame: frameIndex + 1 }, entry }] : [];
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
          {statuses.filter((status) => status === 'approved').length} of {frames.length} key frames approved ·{' '}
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
        {frames.map((beat, frameIndex) => {
          const frame = frameIndex + 1;
          return (
            <StoryboardFrame
              key={beat.beatId}
              label={`${index + 1}.${frame}`}
              line={lines[beat.beatId] ?? ''}
              joined={beat.joined}
              status={statuses[frameIndex] ?? 'unreviewed'}
              entry={entries[frameIndex]}
              {...(onReview && hash
                ? {
                    onReview: (verdict: FrameReview['verdict'] | null, note: string) =>
                      onReview([{ key: { section: scene.title, frame }, entry: verdict ? entryFor(frame, verdict, note) : null }]),
                  }
                : {})}
            >
              <Stage project={project} timeSeconds={stopTime(beat)} />
            </StoryboardFrame>
          );
        })}
      </ol>
    </section>
  );
}
