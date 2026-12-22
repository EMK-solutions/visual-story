import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateProject, type Project } from '@visual-flow/story-core';
import { promptRecordSchema, type PromptRecord } from '@/lib/generation-input';
import { carriedApprovals, withLaterMarks } from '@/lib/storyboard-notes';
import {
  MAX_APPROVALS,
  MAX_NOTES,
  MAX_VERSIONS,
  STORYBOARD_ID,
  VERSION_ID,
  newStoryboard,
  storyboardDocSchema,
  type NewVersion,
  type StoryboardDoc,
  type StoryboardSave,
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
type UpdateResult = Exclude<StoryboardWrite<StoryboardDoc>, { kind: 'unknown-version' }>;
/** A new version is refused when the storyboard already holds `MAX_VERSIONS`, and when its project is not a story (`issue`: the first problem). */
export type AddVersionResult = StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }> | { kind: 'full' } | { kind: 'invalid-project'; issue: string };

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
  const doc = storyboardDocSchema.parse(JSON.parse(text));
  // A copied folder holds a document of another storyboard: damaged, so no write can land in the original.
  if (doc.id !== id) throw new Error('The document does not belong to this folder');
  return doc;
}

/** Writes the document into the folder `id` (checked by the caller), after proving that it reads back. */
function writeDoc(id: string, doc: StoryboardDoc): Promise<void> {
  const checked = storyboardDocSchema.parse(doc);
  return writeFileAtomic(path.join(folderOf(id), DOC_FILE), jsonText(checked));
}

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
    await inQueue(id, () => writeDoc(id, doc));
    return doc;
  }
  throw new Error('No free storyboard id');
}

/**
 * Autosave: never touches the versions or which one is current, so a late save cannot undo a new version. The next
 * document takes the edit's five fields only, so a caller that passes more cannot overwrite `versions`, `id` or `createdAt`.
 * With `knownVersionId` the notes and approvals of later versions stay: the page that saves has not seen them.
 */
export function updateStoryboard(id: string, edit: StoryboardSave, now: Date = new Date()): Promise<UpdateResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<UpdateResult> => {
    const doc = await readDoc(id);
    if (!doc) return { kind: 'missing' };
    const { name, settings, scenes, notes, approvals, knownVersionId } = edit;
    const marks = knownVersionId === undefined ? { notes, approvals } : withLaterMarks({ notes, approvals }, doc, knownVersionId);
    const next: StoryboardDoc = { ...doc, name, settings, scenes, ...marks, updatedAt: now.toISOString() };
    await writeDoc(id, next);
    return { kind: 'ok', value: next };
  });
}

/** *Restore*: makes an earlier version the current one. Unknown version: `unknown-version`. */
export function restoreVersion(id: string, versionId: string, now: Date = new Date()): Promise<StoryboardWrite<StoryboardDoc>> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<StoryboardWrite<StoryboardDoc>> => {
    const doc = await readDoc(id);
    if (!doc) return { kind: 'missing' };
    if (!doc.versions.some((version) => version.id === versionId)) return { kind: 'unknown-version' };
    const next: StoryboardDoc = { ...doc, currentVersionId: versionId, updatedAt: now.toISOString() };
    await writeDoc(id, next);
    return { kind: 'ok', value: next };
  });
}

const nextVersionId = (doc: StoryboardDoc): string => `v${Math.max(0, ...doc.versions.map((version) => Number(version.id.slice(1)))) + 1}`;

/** The project as `validateProject` returns it, or the first problem; null stays null. */
function checkedProject(project: unknown): { ok: true; project: Project | null } | { ok: false; issue: string } {
  if (project === null) return { ok: true, project: null };
  const checked = validateProject(project);
  return checked.ok ? { ok: true, project: checked.project } : { ok: false, issue: checked.issues[0] ?? 'unknown fault' };
}

type Marks = Pick<StoryboardDoc, 'notes' | 'approvals'>;
/** The notes and approvals a new version starts with, to be added to those of the document. */
export type CarryMarks = (doc: StoryboardDoc, versionId: string) => Marks;

/** The document's marks with what the version brings along. The first that fit are added: a version that was paid for is never lost over a note. */
function marksAfter(doc: StoryboardDoc, version: NewVersion, versionId: string, now: Date, carry: CarryMarks | undefined): Marks {
  const approvals = approvalsAfter(doc, version, versionId, now);
  if (carry === undefined) return { notes: doc.notes, approvals };
  const added = carry(doc, versionId);
  return {
    notes: [...doc.notes, ...added.notes.slice(0, MAX_NOTES - doc.notes.length)],
    approvals: [...approvals, ...added.approvals.slice(0, MAX_APPROVALS - approvals.length)],
  };
}

/** The approvals of the base version on the frames an update kept fixed, for the new version; none for any other version. */
function approvalsAfter(doc: StoryboardDoc, version: NewVersion, versionId: string, now: Date): StoryboardDoc['approvals'] {
  if (version.mode !== 'update' || version.basedOn === undefined || version.update === undefined) return doc.approvals;
  return [...doc.approvals, ...carriedApprovals(doc.approvals, version.basedOn, versionId, version.update.fixed.frames, now)];
}

/**
 * Keeps a version's files and makes it the current one. A project that is not a story is refused before any file is
 * written. An update keeps its `update` record and starts with the base version's approvals on the frames that stayed fixed.
 * `carry` (server only) sees the document as it is in the queue, so marks made during the run come along too.
 */
export function addVersion(
  id: string,
  version: NewVersion,
  now: Date = new Date(),
  carry?: CarryMarks,
): Promise<AddVersionResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  const checked = checkedProject(version.project);
  if (!checked.ok) return Promise.resolve({ kind: 'invalid-project', issue: checked.issue });
  return inQueue(id, async (): Promise<AddVersionResult> => {
    const doc = await readDoc(id);
    if (!doc) return { kind: 'missing' };
    if (version.basedOn !== undefined && !doc.versions.some((earlier) => earlier.id === version.basedOn)) return { kind: 'unknown-version' };
    if (doc.versions.length >= MAX_VERSIONS) return { kind: 'full' };
    const versionId = nextVersionId(doc);
    const folder = folderOf(id);
    const record: StoryboardVersion = {
      id: versionId,
      createdAt: now.toISOString(),
      mode: version.mode,
      ...(version.basedOn !== undefined ? { basedOn: version.basedOn } : {}),
      input: version.input,
      answerFile: `${versionId}.answer.json`,
      projectFile: checked.project === null ? null : `${versionId}.project.json`,
      promptFile: version.prompt === undefined ? null : `${versionId}.prompt.json`,
      costUsd: version.costUsd,
      seconds: version.seconds,
      ...(version.update !== undefined ? { update: version.update } : {}),
      ...(version.scenes !== undefined ? { scenes: version.scenes } : {}),
      ...(version.kept !== undefined ? { kept: version.kept } : {}),
    };
    const { notes, approvals } = marksAfter(doc, version, versionId, now, carry);
    const next: StoryboardDoc = { ...doc, versions: [...doc.versions, record], currentVersionId: versionId, notes, approvals, updatedAt: now.toISOString() };
    storyboardDocSchema.parse(next);
    await writeFileAtomic(path.join(folder, record.answerFile), version.answer);
    if (record.projectFile !== null) await writeFileAtomic(path.join(folder, record.projectFile), jsonText(checked.project));
    if (record.promptFile !== null) await writeFileAtomic(path.join(folder, record.promptFile), jsonText(version.prompt));
    await writeDoc(id, next);
    return { kind: 'ok', value: { doc: next, version: record } };
  });
}

/** The stored project, checked as on the way in; a project that does not pass is damaged. */
function readProject(text: string): Project {
  const checked = validateProject(JSON.parse(text));
  if (!checked.ok) throw new Error('The stored project is damaged');
  return checked.project;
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
    project: projectText === null ? null : readProject(projectText),
    prompt: promptText === null ? null : promptRecordSchema.parse(JSON.parse(promptText)),
  };
}
