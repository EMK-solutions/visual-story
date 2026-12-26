// @vitest-environment jsdom
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileScript, projectOutlines, resolveTimeline, type Project } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { goldenText, steadyDigest, storedProjects, storedScripts } from '@/lib/__tests__/golden-files';
import { arePhotosLoading, projectPhotos, requestPhotos } from '../photos';
import { Stage } from '../Stage';
import { fakeImages } from './photo-helpers';

/** What the stage draws inside its camera, for many stored stories: one digest per story. What is around the camera is not in it. */

const STORY_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const OUTLINES_DIR = path.resolve(STORY_DIR, '../../packages/story-maps/src/generated');
const PROJECT_DIRS = ['frame-areas/', 'use-cases/v2/', 'src/components/box-demos/'];
const MAP_SCRIPTS = /^scripts\/(uc-)?map-/;
const STORED_PROJECTS = 42;
const STORED_MAP_SCRIPTS = 31;
const TIMEOUT_MS = 180_000;

/** Where each move is drawn, as a share of its length. */
const MOVE_SHARES = [0.25, 0.75] as const;
const POSE_SHARE = 0.4;

type StageProps = ComponentProps<typeof Stage>;

/** The ids React makes up (`useId`) follow the depth of the tree, not the picture: they are numbered as they come. */
function withPlainIds(html: string): string {
  const names = new Map<string, string>();
  return html.replace(/_R_\w*?_/g, (id) => {
    const name = names.get(id) ?? `id-${names.size}`;
    names.set(id, name);
    return name;
  });
}

function cameraMarkup(props: StageProps): string {
  const page = document.createElement('div');
  page.innerHTML = renderToStaticMarkup(createElement(Stage, props));
  const camera = page.querySelector('[data-testid="camera"]');
  if (!camera) throw new Error(`${props.project.story.id}: no camera`);
  return withPlainIds(camera.outerHTML);
}

/** Every still at rest, also with whole texts, and every move. */
function playMarkups(project: Project): string[] {
  return resolveTimeline(project).segments.flatMap(({ kind, startSeconds, durationSeconds }) => {
    if (kind !== 'hold') return MOVE_SHARES.map((share) => cameraMarkup({ project, timeSeconds: startSeconds + share * durationSeconds }));
    const timeSeconds = startSeconds + durationSeconds / 2;
    return [cameraMarkup({ project, timeSeconds }), cameraMarkup({ project, timeSeconds, wholeText: true })];
  });
}

/** The first transition as a pose, forward and backward. */
function poseMarkups(project: Project): string[] {
  const [first] = project.story.transitions;
  if (!first) return [];
  const ends = [[first.fromSnapshotId, first.toSnapshotId], [first.toSnapshotId, first.fromSnapshotId]] as const;
  return ends.map(([fromSnapshotId, toSnapshotId]) => cameraMarkup({ project, timeSeconds: 0, pose: { fromSnapshotId, toSnapshotId, progress: POSE_SHARE } }));
}

/** The outlines and photos of a story, without which its stage only waits. */
async function loadPictures(project: Project): Promise<void> {
  await Promise.all(projectOutlines(project).map(({ mapId, detail }) => loadOutlines(mapId, detail)));
  const photos = projectPhotos(project);
  requestPhotos(photos, () => undefined);
  await expect.poll(() => arePhotosLoading(photos)).toBe(false);
}

async function lineOf(file: string, project: Project): Promise<string> {
  await loadPictures(project);
  return `${file} play=${steadyDigest(playMarkups(project))} pose=${steadyDigest(poseMarkups(project))}`;
}

async function stageGolden(): Promise<string> {
  const lines: string[] = [];
  for await (const { file, value } of storedProjects(STORY_DIR)) if (PROJECT_DIRS.some((dir) => file.startsWith(dir))) lines.push(await lineOf(file, value));
  for await (const { file, value } of storedScripts(STORY_DIR)) if (MAP_SCRIPTS.test(file)) lines.push(await lineOf(file, compileScript(value)));
  return goldenText(lines);
}

/** With a DOM the address of an outlines file is one of a server, which is not there: it is read from the disk. */
const outlinesFromDisk = async (address: unknown): Promise<Response> => new Response(await readFile(path.join(OUTLINES_DIR, String(address).split('/generated/')[1] ?? '')));

beforeAll(() => {
  fakeImages();
  vi.stubGlobal('fetch', outlinesFromDisk);
});

describe('stage golden record', () => {
  it(
    'keeps what the camera shows of every stored story unchanged',
    async () => {
      const text = await stageGolden();
      const countOf = (part: string): number => text.split('\n').filter((line) => line.split(' ')[0]?.endsWith(part)).length;
      expect(countOf('.project.json')).toBeGreaterThanOrEqual(STORED_PROJECTS);
      expect(countOf('.script.json')).toBeGreaterThanOrEqual(STORED_MAP_SCRIPTS);
      // Change this file only when a picture is meant to differ.
      await expect(text).toMatchFileSnapshot('./__snapshots__/stage-golden.txt');
    },
    TIMEOUT_MS,
  );
});
