'use client';

import { useEffect, useState } from 'react';
import { DEMO_FRAME, type Project } from '@visual-flow/story-core';
import { editedVersion } from '@/components/create/edited-version';
import { readVersion } from '@/components/create/studio-api';
import { Stage } from '../../Stage';
import { fetchVersion } from './gallery-api';

/** A wait, after the frames and the fonts, for maps and photos to settle. */
const SETTLE_MS = 400;

/** Fonts are swapped in when they arrive; a still waits for them. No `document.fonts` (jsdom): nothing to wait for. */
const fontsReady = (): Promise<unknown> => ('fonts' in document ? document.fonts.ready : Promise.resolve());

const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

/** Where the still's version comes from: a gallery version or a storyboard version of the studio. */
export type StillSource = { kind: 'gallery'; patternId: string; versionId: string } | { kind: 'storyboard'; storyboardId: string; versionId: string };

interface Props {
  source: StillSource;
  timeSeconds: number;
}

/** The project of the version; a storyboard version without a project rejects with `This version has no project.` */
async function loadProject(kind: StillSource['kind'], ownerId: string, versionId: string): Promise<Project> {
  if (kind === 'gallery') return (await fetchVersion(ownerId, versionId)).project;
  const read = await readVersion(ownerId, versionId);
  const { project } = editedVersion(read.project, read.answer, read.textSteps);
  if (!project) throw new Error('This version has no project.');
  return project;
}

/** One still of a version at the size of its output (1920 x 1080 until it is loaded) and nothing else; `data-ready="true"` appears once it is drawn. */
export function JudgeStill({ source, timeSeconds }: Props) {
  const { kind, versionId } = source;
  const ownerId = source.kind === 'gallery' ? source.patternId : source.storyboardId;
  const [project, setProject] = useState<Project | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    loadProject(kind, ownerId, versionId).then(
      (loaded) => isCurrent && setProject(loaded),
      (error: unknown) => isCurrent && setProblem(error instanceof Error ? error.message : 'The version could not be loaded.'),
    );
    return () => {
      isCurrent = false;
    };
  }, [kind, ownerId, versionId]);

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

  const { designWidth, designHeight } = project?.frame ?? DEMO_FRAME;
  return (
    <div data-ready={isReady ? 'true' : 'false'} data-problem={problem ?? undefined} style={{ width: designWidth, height: designHeight, background: '#ffffff', overflow: 'hidden' }} className="[&_.stage-frame]:!m-0 [&_.stage-frame]:!w-full">
      {project ? <Stage project={project} timeSeconds={timeSeconds} wholeText /> : null}
    </div>
  );
}
