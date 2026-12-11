'use client';

import { useMemo } from 'react';
import { storylineOutline, type Project } from '@visual-flow/story-core';
import { frameKey, frameStatus, sectionHashes, withFrame, type FrameReview, type StoryReview } from './review';
import { StoryboardSection } from './StoryboardSection';

interface StoryboardProps {
  project: Project;
  /** The script the project was compiled from, for the per-section hashes. */
  script: unknown;
  review: StoryReview;
  /** The whole review after a change; omitted for a read-only board, such as the print view. */
  onReview?: (next: StoryReview) => void;
}

/**
 * Authoring step 3: the key frames of each section as stills, with the line
 * under each, and an approval or change request per key frame. No motion.
 */
export function Storyboard({ project, script, review, onReview }: StoryboardProps) {
  const outline = useMemo(() => storylineOutline(project), [project]);
  const hashes = useMemo(() => sectionHashes(script), [script]);
  const lines = useMemo(() => beatLines(project), [project]);
  const counts = useMemo(() => {
    let total = 0;
    let approved = 0;
    let changes = 0;
    outline.scenes.forEach((scene, index) => {
      scene.beats
        .filter((beat) => beat.kind === 'key')
        .forEach((_, frameIndex) => {
          total += 1;
          const status = frameStatus(review.frames[frameKey(scene.title, frameIndex + 1)], hashes[index]);
          if (status === 'approved') approved += 1;
          if (status === 'changes') changes += 1;
        });
    });
    return { total, approved, changes };
  }, [outline, review, hashes]);
  const apply = (changes: { key: { section: string; frame: number }; entry: FrameReview | null }[]) =>
    onReview?.(changes.reduce((next, change) => withFrame(next, change.key.section, change.key.frame, change.entry), review));

  return (
    <div data-testid="storyboard" className="storyboard flex flex-col gap-6">
      <p className="storyboard-summary text-sm text-slate-600">
        {counts.approved} of {counts.total} key frames approved{counts.changes > 0 ? ` · ${counts.changes} need changes` : ''}
      </p>
      {outline.scenes.map((scene, index) => (
        <StoryboardSection
          key={scene.sceneId}
          project={project}
          index={index}
          scene={scene}
          lines={lines}
          hash={hashes[index]}
          review={review}
          {...(onReview ? { onReview: apply } : {})}
        />
      ))}
    </div>
  );
}

/** Each beat's spoken line, by beat id. */
function beatLines(project: Project): Record<string, string> {
  const segments = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const lines: Record<string, string> = {};
  for (const scene of Object.values(project.story.scenes)) {
    for (const beat of scene.beats) lines[beat.id] = segments.get(beat.speechSegmentId) ?? '';
  }
  return lines;
}
