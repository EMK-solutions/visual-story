'use client';

import { useEffect, useState } from 'react';
import type { Project } from '@visual-flow/story-core';
import { Stage } from '../../Stage';
import { fetchVersion } from './gallery-api';

/** A wait, after the frames and the fonts, for maps and photos to settle. */
const SETTLE_MS = 400;

/** Fonts are swapped in when they arrive; a still waits for them. No `document.fonts` (jsdom): nothing to wait for. */
const fontsReady = (): Promise<unknown> => ('fonts' in document ? document.fonts.ready : Promise.resolve());

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

interface Props {
  patternId: string;
  versionId: string;
  timeSeconds: number;
}

/** One still of a version at 1920 x 1080 and nothing else; `data-ready="true"` appears once it is drawn. */
export function JudgeStill({ patternId, versionId, timeSeconds }: Props) {
  const [project, setProject] = useState<Project | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    fetchVersion(patternId, versionId).then(
      (answer) => isCurrent && setProject(answer.project),
      (error: unknown) => isCurrent && setProblem(error instanceof Error ? error.message : 'The version could not be loaded.'),
    );
    return () => {
      isCurrent = false;
    };
  }, [patternId, versionId]);

  useEffect(() => {
    if (!project) return undefined;
    let isCurrent = true;
    void nextFrame()
      .then(nextFrame)
      .then(fontsReady)
      .then(() => new Promise<void>((resolve) => setTimeout(resolve, SETTLE_MS)))
      .then(() => isCurrent && setIsReady(true));
    return () => {
      isCurrent = false;
    };
  }, [project, timeSeconds]);

  return (
    <div data-ready={isReady ? 'true' : 'false'} data-problem={problem ?? undefined} style={{ width: 1920, height: 1080, background: '#ffffff', overflow: 'hidden' }} className="[&_.stage-frame]:!m-0 [&_.stage-frame]:!w-[1920px]">
      {project ? <Stage project={project} timeSeconds={timeSeconds} wholeText /> : null}
    </div>
  );
}
