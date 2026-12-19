'use client';

import type { Project } from '@visual-flow/story-core';
import { FrameRow } from './FrameRow';
import { sceneLabel } from './create-outcome';
import type { StoryboardView } from './storyboard-view';

/** The sheet: each scene with its key frames as rows. */
export function SceneRows({ project, view }: { project: Project; view: StoryboardView }) {
  return (
    <div className="space-y-6">
      {view.scenes.map((scene) => {
        const heading = sceneLabel(scene.number, scene.title);
        return (
          <section key={scene.sceneId} aria-label={heading} className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">{heading}</h3>
            <ol className="divide-y divide-slate-100">
              {scene.frames.map((frame) => (
                <FrameRow key={frame.snapshotId} project={project} frame={frame} />
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
