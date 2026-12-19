'use client';

import type { Project } from '@visual-flow/story-core';
import { Stage } from '../Stage';

export interface FrameStillProps {
  project: Project;
  seconds: number;
  label: string;
}

/** One still of the story at a time, drawn as the lab's storyboard sheet draws it. */
export function FrameStill({ project, seconds, label }: FrameStillProps) {
  return (
    <div role="img" aria-label={label} className="storyboard-still overflow-hidden rounded-md [&_.stage-frame]:!w-full">
      <Stage project={project} timeSeconds={seconds} wholeText />
    </div>
  );
}
