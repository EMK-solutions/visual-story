import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  compileScript,
  compileStoryboardSpec,
  isSpeakerOnly,
  lineWords,
  parseProject,
  parseStoryboardSpec,
  pictureIssues,
  storyLines,
  varietyReport,
  viewFrame,
  type Project,
} from '@visual-flow/story-core';
import { DEMO_STORIES } from '@/components/demo-stories';
import {
  galleryPatternSchema,
  type GalleryCounts,
  type GalleryPatternFile,
  type GalleryPatternSummary,
  type GalleryVersionFile,
} from '@/lib/gallery-types';
import type { FrameSourceInput } from '@/lib/frame-origins';
import { patternSection } from '@/lib/gallery-sections';
import { galleryRoot } from './gallery-marks';
import { frameAreasDir } from './frame-areas';
import { readVersionInput } from './generation-input';

export type Compiled = { ok: true; project: Project } | { ok: false; issues: string[] };

const fail = (...issues: string[]): Compiled => ({ ok: false, issues });
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The issues an error carries (`ScriptError`, `ProjectValidationError`), or its message. */
function issuesOf(error: unknown): string[] {
  const issues = typeof error === 'object' && error !== null && 'issues' in error ? (error as { issues: unknown }).issues : null;
  if (Array.isArray(issues) && issues.length > 0) return issues.map((issue) => (typeof issue === 'string' ? issue : JSON.stringify(issue)));
  return [messageOf(error)];
}

/** One folder per pattern, found by its `pattern.json`: `<root>/<group>/<pattern>/`. */
export interface PatternEntry {
  dir: string;
  pattern: GalleryPatternFile;
}

const isFolder = async (dir: string): Promise<string[]> => {
  try {
    return (await readdir(dir, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  } catch {
    return [];
  }
};

/** Every readable `pattern.json`, and a plain line for each one that is not. */
export async function findPatterns(root: string = galleryRoot()): Promise<{ entries: PatternEntry[]; problems: string[] }> {
  const entries: PatternEntry[] = [];
  const problems: string[] = [];
  for (const group of await isFolder(root)) {
    for (const folder of await isFolder(path.join(root, group))) {
      const dir = path.join(root, group, folder);
      const label = `${group}/${folder}`;
      let text: string;
      try {
        text = await readFile(path.join(dir, 'pattern.json'), 'utf8');
      } catch {
        continue;
      }
      try {
        const parsed = galleryPatternSchema.safeParse(JSON.parse(text));
        if (parsed.success) entries.push({ dir, pattern: parsed.data });
        else problems.push(`${label}: ${parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ')}`);
      } catch (error) {
        problems.push(`${label}: pattern.json is not JSON (${messageOf(error)})`);
      }
    }
  }
  return { entries, problems };
}

function compileSpecText(text: string): Compiled {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) return fail(...parsed.issues);
  const compiled = compileStoryboardSpec(parsed.spec, { id: 'spec' });
  return compiled.ok ? { ok: true, project: compiled.project } : fail(...compiled.issues);
}

async function compileFile(dir: string, file: string): Promise<Compiled> {
  const name = path.basename(file);
  if (name !== file) return fail('The file name must not have a path');
  const text = await readFile(path.join(dir, name), 'utf8');
  if (name.endsWith('.spec.md')) return compileSpecText(text);
  const json: unknown = JSON.parse(text);
  return { ok: true, project: name.endsWith('.script.json') ? compileScript(json) : parseProject(json) };
}

/** A version compiled to a project; never throws. */
export async function compileVersion(entry: PatternEntry, version: GalleryVersionFile): Promise<Compiled> {
  try {
    if (version.fixture !== undefined) {
      const fixture = (DEMO_STORIES as Record<string, { build: () => Project } | undefined>)[version.fixture];
      return fixture ? { ok: true, project: fixture.build() } : fail(`No demo story "${version.fixture}"`);
    }
    return await compileFile(entry.dir, version.file ?? '');
  } catch (error) {
    return fail(...issuesOf(error));
  }
}

/** Key stills with a cut-off or an overlap, counted as `run-briefs measure` does. The speaker covers what a `speaker` picture holds. */
function pictureFaults(project: Project): number {
  const { story } = project;
  return story.snapshots
    .filter((snapshot) => (snapshot.kind ?? 'key') === 'key' && !isSpeakerOnly(snapshot))
    .reduce((total, snapshot) => total + pictureIssues(story.elements, snapshot, viewFrame(project, snapshot)).length, 0);
}

const joinedWords = (text: string): string => lineWords(text).join(' ');

/** What a version shows beside its stills; the words are those of the pattern's words file. */
export function versionCounts(project: Project, words: string): GalleryCounts {
  const report = varietyReport(project);
  const share = (value: number): number | null => (report.pictureChanges === 0 ? null : value);
  const spoken = storyLines(project).map((line) => line.text).join(' ');
  return {
    keyStills: report.keyStills,
    seconds: report.seconds,
    carryOrTransform: share(report.carryOrTransformShare),
    camera: share(report.camera.share),
    replace: share(report.replace.share),
    leads: report.leads,
    medianFill: report.medianFill,
    pictureFaults: pictureFaults(project),
    motionFaults: report.motionFaults,
    wordsMatch: joinedWords(spoken) === joinedWords(words),
  };
}

async function readWords(entry: PatternEntry): Promise<string> {
  const name = path.basename(entry.pattern.words);
  return readFile(path.join(entry.dir, name), 'utf8').catch(() => '');
}

async function summaryOf(entry: PatternEntry): Promise<GalleryPatternSummary> {
  const { pattern } = entry;
  const versions = await Promise.all(
    pattern.versions.map(async (version) => {
      const { id, label, style, source } = version;
      const [compiled, input] = await Promise.all([compileVersion(entry, version), readVersionInput(entry.dir, version)]);
      return {
        id,
        label,
        style,
        ...(source !== undefined ? { source } : {}),
        ok: compiled.ok,
        issues: compiled.ok ? [] : compiled.issues,
        ...(input ? { input } : {}),
        ...(version.prompt !== undefined ? { hasPrompt: true } : {}),
      };
    }),
  );
  const { id, title, group, phase, useCase, about, style } = pattern;
  return { id, title, group, section: patternSection(pattern).section, phase, useCase, ...(about !== undefined ? { about } : {}), ...(style !== undefined ? { style } : {}), words: await readWords(entry), versions };
}

/** Every pattern sorted by phase, then id; a broken `pattern.json` is in `problems` and hides no other. */
export async function listPatterns(root: string = galleryRoot()): Promise<{ patterns: GalleryPatternSummary[]; problems: string[] }> {
  const { entries, problems } = await findPatterns(root);
  const patterns = await Promise.all(entries.map(summaryOf));
  patterns.sort((a, b) => a.phase.localeCompare(b.phase) || a.id.localeCompare(b.id));
  return { patterns, problems };
}

/** One pattern and one of its versions, or null when either is not there. */
export async function findVersion(patternId: string, versionId: string, root: string = galleryRoot()): Promise<{ entry: PatternEntry; version: GalleryVersionFile } | null> {
  const { entries } = await findPatterns(root);
  const entry = entries.find((candidate) => candidate.pattern.id === patternId);
  const version = entry?.pattern.versions.find((candidate) => candidate.id === versionId);
  return entry && version ? { entry, version } : null;
}

export const wordsOf = readWords;

/** The run file a mixed-mode version names in its `source` (`… test-runs/mixed/<file>.json`). */
const MIXED_RUN = /test-runs\/mixed\/([\w.-]+\.json)/;

/** A spec v3 run's file names its story: `test-runs/v3/<fa-id>-<pace>-<model>….json`. */
const V3_RUN = /test-runs\/v3\/(fa-[a-z-]+?)-(?:by-content|[a-z]+)-(?:gpt|claude|gemini)/;

/**
 * The spec v3 answer a version was built from: a hand-written one (`fixture` of `frame-areas/`), or a model draft
 * (`v3-<key>`, its run in `source`) kept as `frame-areas/drafts/<fa-id>.<key>.answer.json`. Null for other versions.
 */
export function v3AnswerPath(version: GalleryVersionFile, root: string = process.cwd()): string | null {
  if (!version.id.startsWith('v3-')) return null;
  if (version.fixture?.startsWith('fa-')) return path.join(frameAreasDir(root), `${version.fixture}.answer.json`);
  const id = V3_RUN.exec(version.source ?? '')?.[1];
  return id ? path.join(frameAreasDir(root), 'drafts', `${id}.${version.id.slice(3)}.answer.json`) : null;
}

/**
 * What a version was made from, for "How this frame was made": the parsed spec of a `.spec.md`, the spec v3 answer
 * of a `v3-…` version, or the model's answer from the run file a mixed version names. Null when neither is there or readable.
 */
export async function versionSource(entry: PatternEntry, version: GalleryVersionFile): Promise<FrameSourceInput | null> {
  try {
    if (version.file?.endsWith('.spec.md')) {
      const parsed = parseStoryboardSpec(await readFile(path.join(entry.dir, version.file), 'utf8'));
      return parsed.ok ? { kind: 'spec', spec: parsed.spec } : null;
    }
    const v3 = v3AnswerPath(version);
    if (v3 !== null) return { kind: 'v3', answer: JSON.parse(await readFile(v3, 'utf8')) as unknown };
    const run = MIXED_RUN.exec(version.source ?? '')?.[1];
    if (!run) return null;
    const kept = JSON.parse(await readFile(path.join(process.cwd(), 'test-runs', 'mixed', run), 'utf8')) as { answer?: unknown };
    const answer: unknown = typeof kept.answer === 'string' ? JSON.parse(kept.answer) : kept.answer;
    return answer === undefined ? null : { kind: 'mixed', answer };
  } catch {
    return null;
  }
}
