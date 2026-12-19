import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Project } from '@visual-flow/story-core';
import { promptRecordSchema, type PromptRecord } from '@/lib/generation-input';
import {
  STORYBOARD_ID,
  VERSION_ID,
  newStoryboard,
  storyboardDocSchema,
  type NewVersion,
  type StoryboardDoc,
  type StoryboardEdit,
  type StoryboardSummary,
  type StoryboardVersion,
} from '@/lib/storyboard-doc';

/**
 * Storyboards as files: `apps/story/storyboards/<id>/storyboard.json` (the document) and, per version,
 * `<v>.answer.json`, `<v>.project.json` and `<v>.prompt.json`. Git-ignored, until Supabase (M5).
 * Every id is checked before a path is joined; file names are made from the version id.
 */
const DOC_FILE = 'storyboard.json';
const SUFFIX_LENGTH = 6;
const MAX_ID_TRIES = 3;
const MAX_SLUG_LENGTH = 40;
const RENAME_WAITS_MS = [30, 100, 250];

export type StoryboardWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'unknown-version' };

const rootDir = (): string => path.join(process.cwd(), 'storyboards');
const folderOf = (id: string): string => path.join(rootDir(), id);
const hasCode = (error: unknown, ...codes: string[]): boolean => error instanceof Error && 'code' in error && typeof error.code === 'string' && codes.includes(error.code);

/** The last change of each storyboard that is under way; on `globalThis` because every route can have its own copy of this module. */
const QUEUES_KEY = Symbol.for('visualstory.storyboard-queues');
type Queues = Map<string, Promise<void>>;

function queues(): Queues {
  const holder = globalThis as { [QUEUES_KEY]?: Queues };
  return (holder[QUEUES_KEY] ??= new Map());
}

/** Runs the changes of one storyboard one after the other, also after one that failed. Never call it inside itself. */
function inQueue<T>(id: string, change: () => Promise<T>): Promise<T> {
  const all = queues();
  const result = (all.get(id) ?? Promise.resolve()).then(change);
  const done: Promise<void> = result
    .then(
      () => undefined,
      () => undefined,
    )
    .then(() => {
      if (all.get(id) === done) all.delete(id);
    });
  all.set(id, done);
  return result;
}

/** On Windows a virus scanner can hold a file for a moment, so the rename is tried again. */
async function renameFile(from: string, to: string): Promise<void> {
  for (const wait of RENAME_WAITS_MS) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (!hasCode(error, 'EPERM', 'EBUSY')) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  await rename(from, to);
}

/** Writes to a temp file, then renames it over the old one, so a crash never leaves half a file. */
async function writeFileAtomic(file: string, text: string): Promise<void> {
  const draft = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(draft, text, 'utf8');
    await renameFile(draft, file);
  } finally {
    await rm(draft, { force: true }).catch(() => undefined);
  }
}

const jsonText = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

async function readText(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null;
    throw error;
  }
}

/** The document of a storyboard, checked. Throws when it can't be read or is damaged. */
async function readDoc(id: string): Promise<StoryboardDoc | null> {
  const text = await readText(path.join(folderOf(id), DOC_FILE));
  if (text === null) return null;
  return storyboardDocSchema.parse(JSON.parse(text));
}

const writeDoc = (doc: StoryboardDoc): Promise<void> => writeFileAtomic(path.join(folderOf(doc.id), DOC_FILE), jsonText(doc));

/** Newest change first. A folder with a bad name or a document that does not read is left out. */
export async function listStoryboards(): Promise<StoryboardSummary[]> {
  let entries: string[];
  try {
    entries = await readdir(rootDir());
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return [];
    throw error;
  }
  const summaries: StoryboardSummary[] = [];
  for (const entry of entries) {
    if (!STORYBOARD_ID.test(entry)) continue;
    try {
      const doc = await readDoc(entry);
      if (doc) summaries.push({ id: doc.id, name: doc.name, updatedAt: doc.updatedAt, scenes: doc.scenes.length, versions: doc.versions.length });
    } catch {
      // A folder whose document does not read stays out of the list.
    }
  }
  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Null for a bad id or none; throws for a document that is unreadable or damaged. */
export async function readStoryboard(id: string): Promise<StoryboardDoc | null> {
  if (!STORYBOARD_ID.test(id)) return null;
  return readDoc(id);
}

function slugOf(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '');
  return slug === '' ? 'storyboard' : slug;
}

const defaultRandom = (): string => randomUUID().replace(/-/g, '');

export async function createStoryboard(name: string, now: Date = new Date(), random: () => string = defaultRandom): Promise<StoryboardDoc> {
  await mkdir(rootDir(), { recursive: true });
  const slug = slugOf(name);
  for (let attempt = 0; attempt < MAX_ID_TRIES; attempt += 1) {
    const id = `${slug}-${random().slice(0, SUFFIX_LENGTH)}`;
    if (!STORYBOARD_ID.test(id)) continue;
    try {
      await mkdir(folderOf(id));
    } catch (error) {
      if (hasCode(error, 'EEXIST')) continue;
      throw error;
    }
    const doc = newStoryboard(id, name, now);
    await inQueue(id, () => writeDoc(doc));
    return doc;
  }
  throw new Error('No free storyboard id');
}

export function updateStoryboard(id: string, edit: StoryboardEdit, now: Date = new Date()): Promise<StoryboardWrite<StoryboardDoc>> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<StoryboardWrite<StoryboardDoc>> => {
    const doc = await readDoc(id);
    if (!doc) return { kind: 'missing' };
    if (edit.currentVersionId !== null && !doc.versions.some((version) => version.id === edit.currentVersionId)) return { kind: 'unknown-version' };
    const next: StoryboardDoc = { ...doc, ...edit, updatedAt: now.toISOString() };
    await writeDoc(next);
    return { kind: 'ok', value: next };
  });
}

const nextVersionId = (doc: StoryboardDoc): string => `v${Math.max(0, ...doc.versions.map((version) => Number(version.id.slice(1)))) + 1}`;

export function addVersion(
  id: string,
  version: NewVersion,
  now: Date = new Date(),
): Promise<StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }>> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }>> => {
    const doc = await readDoc(id);
    if (!doc) return { kind: 'missing' };
    if (version.basedOn !== undefined && !doc.versions.some((earlier) => earlier.id === version.basedOn)) return { kind: 'unknown-version' };
    const versionId = nextVersionId(doc);
    if (!VERSION_ID.test(versionId)) throw new Error('Too many versions');
    const folder = folderOf(id);
    const record: StoryboardVersion = {
      id: versionId,
      createdAt: now.toISOString(),
      mode: version.mode,
      ...(version.basedOn !== undefined ? { basedOn: version.basedOn } : {}),
      input: version.input,
      answerFile: `${versionId}.answer.json`,
      projectFile: version.project === null ? null : `${versionId}.project.json`,
      promptFile: version.prompt === undefined ? null : `${versionId}.prompt.json`,
      costUsd: version.costUsd,
      seconds: version.seconds,
    };
    await writeFileAtomic(path.join(folder, record.answerFile), version.answer);
    if (record.projectFile !== null) await writeFileAtomic(path.join(folder, record.projectFile), jsonText(version.project));
    if (record.promptFile !== null) await writeFileAtomic(path.join(folder, record.promptFile), jsonText(version.prompt));
    const next: StoryboardDoc = { ...doc, versions: [...doc.versions, record], currentVersionId: versionId, updatedAt: now.toISOString() };
    await writeDoc(next);
    return { kind: 'ok', value: { doc: next, version: record } };
  });
}

/** A version with the files it points to; null for a bad id or none. */
export async function readVersion(
  id: string,
  versionId: string,
): Promise<{ version: StoryboardVersion; answer: string | null; project: Project | null; prompt: PromptRecord | null } | null> {
  if (!STORYBOARD_ID.test(id) || !VERSION_ID.test(versionId)) return null;
  const doc = await readDoc(id);
  const version = doc?.versions.find((candidate) => candidate.id === versionId);
  if (!version) return null;
  const folder = folderOf(id);
  const answer = await readText(path.join(folder, version.answerFile));
  const projectText = version.projectFile === null ? null : await readText(path.join(folder, version.projectFile));
  const promptText = version.promptFile === null ? null : await readText(path.join(folder, version.promptFile));
  return {
    version,
    answer,
    project: projectText === null ? null : (JSON.parse(projectText) as Project),
    prompt: promptText === null ? null : promptRecordSchema.parse(JSON.parse(promptText)),
  };
}
