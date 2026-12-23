import { createHash } from 'node:crypto';
import { frameLabels, keySnapshotGroups, stopTime, storylineOutline, countBucket, type Project, type Snapshot } from '@visual-flow/story-core';
import { DEMO_STORIES, type FixtureId } from '@/components/demo-stories';
import { listedRows, placeLabel, placeOf } from '@/components/story-sections';
import { USE_CASES } from '@/components/use-case-versions';
import type { GalleryVersionFile } from '@/lib/gallery-types';
import type { FrameOrigin, FrameSource, KeyFrame, KeyFrameList } from '@/lib/key-frame-types';
import { versionSection } from '@/lib/gallery-sections';
import { sectionInfo, type SectionId } from '@/lib/sections';
import { compileVersion, findPatterns, type PatternEntry } from './gallery';
import { readBestSourceKeys } from './best-versions';
import { galleryRoot } from './gallery-marks';
import { readV2, v2Ids } from './use-cases-v2';

/**
 * The stories of the key-frame gallery and their key snapshots. The player's demos (without the v1
 * of the rebuilt use cases), the v2 of the use cases, and the gallery's versions that are files.
 */

export interface SourceEntry {
  source: FrameSource;
  build: () => Promise<Project>;
}

/** The group of a v2 file that no row of the player lists. */
export const NOT_IN_PLAYER = 'Not in the player';

/** One source per row of the player that shows a v1, in list order. */
function demoSources(): SourceEntry[] {
  return listedRows()
    .filter(({ row }) => row.versions.includes('v1'))
    .map(({ row: { id }, place }) => ({
      source: { key: `demo:${id}`, kind: 'demo', label: `${DEMO_STORIES[id].label}${USE_CASES.includes(id) ? ' v1' : ''}`, section: place.section.id, group: placeLabel(place), origin: 'demo', best: false },
      build: async () => DEMO_STORIES[id].build(),
    }));
}

/** The section and group of a v2 file: its row in the player, else Storyboards from speech / `NOT_IN_PLAYER` (a v2 file is a draft from the words). */
export function v2Place(id: string): { section: SectionId; group: string } {
  const place = id in DEMO_STORIES ? placeOf(id as FixtureId, 'v2') : undefined;
  if (place) return { section: place.section.id, group: placeLabel(place) };
  return { section: 'from-speech', group: `${sectionInfo('from-speech').title} / ${NOT_IN_PLAYER}` };
}

async function v2Sources(): Promise<SourceEntry[]> {
  return (await v2Ids()).map((id) => ({
    source: { key: `v2:${id}`, kind: 'v2', label: `${(DEMO_STORIES as Record<string, { label: string }>)[id]?.label ?? id} v2`, ...v2Place(id), origin: 'mixed-by-model', best: false },
    build: async () => {
      const project = await readV2(id);
      if (!project) throw new Error(`No v2 for ${id}`);
      return project;
    },
  }));
}

/** How a gallery version was made, from its file and source note. */
export function versionOrigin(file: string, source = ''): FrameOrigin {
  if (/claude code/i.test(source) || file.endsWith('.script.json')) return 'by-hand';
  if (file.endsWith('.spec.md')) return 'spec-by-model';
  return /mixed-run/.test(source) ? 'mixed-by-model' : 'free-by-model';
}

function gallerySource(entry: PatternEntry, version: GalleryVersionFile): SourceEntry {
  const section = versionSection(entry.pattern, version);
  return {
    source: {
      key: `gallery:${entry.pattern.id}/${version.id}`,
      kind: 'gallery',
      label: `${entry.pattern.title} · ${version.label}`,
      section,
      group: `${sectionInfo(section).title} / ${entry.pattern.group} (gallery)`,
      origin: versionOrigin(version.file ?? '', version.source),
      best: false,
    },
    build: async () => {
      const compiled = await compileVersion(entry, version);
      if (!compiled.ok) throw new Error(compiled.issues.join('; '));
      return compiled.project;
    },
  };
}

async function gallerySources(root: string): Promise<SourceEntry[]> {
  const { entries } = await findPatterns(root);
  return entries.flatMap((entry) => entry.pattern.versions.filter((version) => version.file !== undefined).map((version) => gallerySource(entry, version)));
}

/** Every source, in the order the page shows them; the sources whose key is in `best` are marked best. */
export async function frameSources(root = galleryRoot(), best: ReadonlySet<string> = new Set<string>()): Promise<SourceEntry[]> {
  const entries = [...demoSources(), ...(await v2Sources()), ...(await gallerySources(root))];
  return entries.map((entry) => ({ ...entry, source: { ...entry.source, best: best.has(entry.source.key) } }));
}

/** A short hash of what a snapshot shows: its camera and boxes, and its layout when it has one (so the marks of frames without one stay). */
export const pictureHash = ({ camera, states, staging }: Snapshot): string =>
  createHash('sha1').update(JSON.stringify({ camera: camera ?? null, states, ...(staging ? { staging } : {}) })).digest('hex').slice(0, 10);

/** The key frames of one story, with their labels and the time the player stops on each. */
export function framesOf(sourceKey: string, project: Project): KeyFrame[] {
  const times = new Map<string, number>();
  for (const scene of storylineOutline(project).scenes) {
    for (const group of keySnapshotGroups(scene)) if (!times.has(group.key.snapshotId)) times.set(group.key.snapshotId, stopTime(group.key));
  }
  const snapshots = new Map(project.story.snapshots.map((snapshot) => [snapshot.id, snapshot]));
  return frameLabels(project).flatMap((labels) => {
    const snapshot = snapshots.get(labels.snapshotId);
    const time = times.get(labels.snapshotId);
    if (!snapshot || time === undefined) return [];
    const hash = pictureHash(snapshot);
    const { snapshotId, title, index, count, arrangement, types, moveIn, role } = labels;
    return [{ id: `${sourceKey}#${snapshotId}#${hash}`, sourceKey, snapshotId, hash, title, index, timeSeconds: time, arrangement, count, countBucket: countBucket(count), types, moveIn, role }];
  });
}

/** Every source and its frames; a source that fails to build is a problem and hides no other. */
export async function listKeyFrames(root = galleryRoot()): Promise<KeyFrameList> {
  const { keys, problem } = await readBestSourceKeys(root);
  const entries = await frameSources(root, keys);
  const sourceKeys = new Set(entries.map((entry) => entry.source.key));
  const missing = [...keys].filter((key) => !sourceKeys.has(key)).map((key) => `best ${key}: no such source`);
  const marksProblem = problem === null ? [] : [problem];
  const built = await Promise.all(
    entries.map(async ({ source, build }) => {
      try {
        return { source, frames: framesOf(source.key, await build()), problem: null };
      } catch (error) {
        return { source, frames: [], problem: `${source.key}: ${error instanceof Error ? error.message : String(error)}` };
      }
    }),
  );
  return {
    sources: built.filter((each) => each.problem === null).map((each) => each.source),
    frames: built.flatMap((each) => each.frames),
    bestProblem: problem !== null || missing.length > 0 || built.some((each) => each.problem !== null && each.source.best),
    problems: [...marksProblem, ...missing, ...built.flatMap((each) => (each.problem === null ? [] : [each.problem]))],
  };
}

/** The project of one source, or null when there is no such source. */
export async function sourceProject(key: string, root = galleryRoot()): Promise<Project | null> {
  const entry = (await frameSources(root)).find((each) => each.source.key === key);
  return entry ? entry.build() : null;
}
