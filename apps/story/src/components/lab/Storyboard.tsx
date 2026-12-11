'use client';

import { useMemo, useState } from 'react';
import { keySnapshotGroups, storylineOutline, type Project } from '@visual-flow/story-core';
import { frameKey, frameStatus, sectionHashes, withFrame, type FrameRef, type FrameReview, type StoryReview } from './review';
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
 * Authoring step 3: the key snapshots of each section as stills, with the line
 * over each and an approval or change request per key snapshot. The interim
 * snapshots leading to a key snapshot fold under it. No motion.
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
      keySnapshotGroups(scene).forEach((_, frameIndex) => {
          total += 1;
          const status = frameStatus(review.frames[frameKey(scene.title, frameIndex + 1)], hashes[index]);
          if (status === 'approved') approved += 1;
          if (status === 'changes') changes += 1;
      });
    });
    return { total, approved, changes };
  }, [outline, review, hashes]);
  const [showInterim, setShowInterim] = useState(false);
  const interimCount = useMemo(
    () => outline.scenes.reduce((sum, scene) => sum + scene.beats.filter((beat) => beat.kind === 'interim').length, 0),
    [outline],
  );
  const apply = (changes: { key: FrameRef; entry: FrameReview | null }[]) =>
    onReview?.(changes.reduce((next, change) => withFrame(next, change.key, change.entry), review));

  return (
    <div data-testid="storyboard" className="storyboard flex flex-col gap-6">
      <div className="storyboard-summary flex flex-wrap items-center gap-3 text-sm text-slate-600">
        <p>
          {counts.approved} of {counts.total} key snapshots approved{counts.changes > 0 ? ` · ${counts.changes} need changes` : ''}
        </p>
        {interimCount > 0 ? (
          <label className="no-print ml-auto flex items-center gap-1 text-xs">
            <input type="checkbox" checked={showInterim} onChange={(event) => setShowInterim(event.target.checked)} />
            Expand all interim snapshots ({interimCount})
          </label>
        ) : null}
      </div>
      {outline.scenes.map((scene, index) => (
        <StoryboardSection
          key={scene.sceneId}
          project={project}
          index={index}
          scene={scene}
          lines={lines}
          hash={hashes[index]}
          review={review}
          showInterim={showInterim}
          {...(onReview ? { onReview: apply } : {})}
        />
      ))}
    </div>
  );
}

/** Each beat's spoken line, by beat id. */
export function beatLines(project: Project): Record<string, string> {
  const segments = new Map(project.speech.segments.map((segment) => [segment.id, segment.text]));
  const lines: Record<string, string> = {};
  for (const scene of Object.values(project.story.scenes)) {
    for (const beat of scene.beats) lines[beat.id] = segments.get(beat.speechSegmentId) ?? '';
  }
  return lines;
}
