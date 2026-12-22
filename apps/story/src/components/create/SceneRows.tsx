'use client';

import type { Project } from '@visual-flow/story-core';
import type { BoardReview } from './board-review';
import { FrameRow } from './FrameRow';
import { NoteBox } from './NoteBox';
import { sceneLabel, sceneNoteLabel } from './create-outcome';
import type { StoryboardView } from './storyboard-view';

export interface SceneRowsProps {
  project: Project;
  view: StoryboardView;
  /** Frame controls and a note per scene; absent: view only. */
  review?: BoardReview;
}

/** The sheet: each scene with its key frames as rows, and its note when the board is reviewed. */
export function SceneRows({ project, view, review }: SceneRowsProps) {
  return (
    <div className="space-y-6">
      {view.scenes.map((scene) => {
        const heading = sceneLabel(scene.number, scene.title);
        return (
          <section key={scene.sceneId} aria-label={heading} className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">{heading}</h3>
            <ol className="divide-y divide-slate-100">
              {scene.frames.map((frame) => (
                <FrameRow key={frame.snapshotId} project={project} frame={frame} review={review} />
              ))}
            </ol>
            {review && (
              <NoteBox
                label={sceneNoteLabel(scene.number, scene.title)}
                value={review.noteText({ scope: 'scene', target: scene.sceneId })}
                onChange={(text) => review.setNote({ scope: 'scene', target: scene.sceneId }, text)}
                disabled={review.isLocked}
              />
            )}
          </section>
        );
      })}
    </div>
  );
}
