import { randomUUID } from 'node:crypto';
import { access, copyFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { validateProject, type Project } from '@visual-flow/story-core';
import { promptRecordSchema, type PromptRecord } from '@/lib/generation-input';
import { layoutOfVersion } from '@/lib/story-format';
import { approvalsOf, carriedApprovals, newNoteId, notesOf } from '@/lib/storyboard-notes';
import {
  MAX_APPROVALS,
  MAX_NOTES,
  MAX_VERSIONS,
  STORYBOARD_ID,
  VERSION_ID,
  newStoryboard,
  type NewVersion,
  type StoryboardDoc,
  type StoryboardSave,
  type StoryboardSummary,
  type StoryboardVersion,
} from '@/lib/storyboard-doc';
import {
  MAX_EDITIONS,
  editionDoc,
  editionSummaries,
  isActive,
  keyFramesVersion,
  lastVersionOf,
  plainVersion,
  readStored,
  storedFromDoc,
  storedStoryboardSchema,
  withEdition,
  withEditionEdit,
  withEditionMarks,
  withOwnLook,
  withSharedLookOf,
  withoutVersions,
  type EditionChange,
  type EditionSummary,
  type NewEdition,
  type OldSchema,
  type StoredStoryboard,
  type StoredVersion,
  type StoryEdition,
} from '@/lib/story-editions';
import { EditionError } from './edition-error';
import { hasCode, jsonText, readText, removeFile, writeFileAtomic } from './files';
import { createQueue } from './queue';

/**
 * Storyboards as files: `apps/story/storyboards/<id>/storyboard.json` (the document) and, per version,
 * `<v>.answer.json`, `<v>.project.json` and `<v>.prompt.json`. Git-ignored, until Supabase (M5).
 * The document holds all variants of the story (ADR-016); every function here works on one of them and hands it out as a
 * `StoryboardDoc`. Without the name of a variant a storyboard must have only one: else a page that is open while another
 * variant comes and goes would write into the wrong one.
 * Every id is checked before a path is joined; file names are made from the version id.
 */
const DOC_FILE = 'storyboard.json';
/** The document in an older form (before variants, before the shared look), kept once, at its first change since. */
const oldDocFile = (schema: 1 | 2): string => `storyboard.schema${schema}.json`;
const SUFFIX_LENGTH = 6;
const MAX_ID_TRIES = 3;
const MAX_SLUG_LENGTH = 40;

export type StoryboardWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'unknown-version' };
type UpdateResult = Exclude<StoryboardWrite<StoryboardDoc>, { kind: 'unknown-version' }>;
/** A new version is refused when the storyboard already holds `MAX_VERSIONS`, and when its project is not a story (`issue`: the first problem). */
export type AddVersionResult = StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }> | { kind: 'full' } | { kind: 'invalid-project'; issue: string };

const rootDir = (): string => path.join(process.cwd(), 'storyboards');
const folderOf = (id: string): string => path.join(rootDir(), id);
const inQueue = createQueue('visualstory.storyboard-queues');

/** The folder of a storyboard, for what is kept beside its document; null for a bad id or when there is no such storyboard. */
export async function storyboardFolder(id: string): Promise<string | null> {
  if (!STORYBOARD_ID.test(id)) return null;
  try {
    await access(path.join(folderOf(id), DOC_FILE));
    return folderOf(id);
  } catch (error) {
    if (hasCode(error, 'ENOENT')) return null;
    throw error;
  }
}

/** A document as read; `oldSchema`: the older form its file is in. */
interface Held {
  stored: StoredStoryboard;
  oldSchema: OldSchema;
}

/** The document of a storyboard, checked. Throws when it can't be read or is damaged. */
async function readDoc(id: string): Promise<Held | null> {
  const text = await readText(path.join(folderOf(id), DOC_FILE));
  if (text === null) return null;
  const held = readStored(JSON.parse(text));
  // A copied folder holds a document of another storyboard: damaged, so no write can land in the original.
  if (held.stored.id !== id) throw new Error('The document does not belong to this folder');
  return held;
}

/** Keeps the file in its older form beside the document; one that is there already stays. */
async function keepOldDoc(id: string, schema: 1 | 2): Promise<void> {
  const kept = path.join(folderOf(id), oldDocFile(schema));
  if ((await readText(kept)) !== null) return;
  const text = await readText(path.join(folderOf(id), DOC_FILE));
  if (text !== null) await writeFileAtomic(kept, text);
}

/** Writes the document into the folder `id` (checked by the caller), after proving that it reads back. */
async function writeDoc(id: string, stored: StoredStoryboard, oldSchema: OldSchema): Promise<void> {
  const checked = storedStoryboardSchema.parse(stored);
  if (oldSchema !== null) await keepOldDoc(id, oldSchema);
  await writeFileAtomic(path.join(folderOf(id), DOC_FILE), jsonText(checked));
}

/** The variant with this id; without one, the only one there is, archived ones counted. */
function editionOf({ editions }: StoredStoryboard, editionId?: string): StoryEdition {
  if (editionId !== undefined) {
    const named = editions.find(({ id }) => id === editionId);
    if (named === undefined) throw new EditionError('No such variant.', 404);
    return named;
  }
  const [only, ...others] = editions;
  if (only === undefined || others.length > 0) throw new EditionError('This storyboard has several variants, and the request does not say which one. Reload the page.', 400);
  return only;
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
      const stored = (await readDoc(entry))?.stored;
      if (!stored) continue;
      const { id, name, updatedAt, scenes, versions, editions } = stored;
      summaries.push({ id, name, updatedAt, scenes: scenes.length, versions: versions.length, editions: editions.filter(isActive).map((edition) => edition.name) });
    } catch {
      // A folder whose document does not read stays out of the list.
    }
  }
  return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** One variant as a document, which one it is, and what the storyboard has besides. */
export interface EditionView {
  doc: StoryboardDoc;
  editionId: string;
  editions: EditionSummary[];
}

const viewOf = (stored: StoredStoryboard, editionId: string): EditionView => ({ doc: editionDoc(stored, editionId), editionId, editions: editionSummaries(stored) });

/** Which variant: by its id, else the one that holds a version, else the only one. */
export interface WhichEdition {
  editionId?: string;
  versionId?: string;
}

/** Null for a bad id or none; throws for a document that is unreadable or damaged, and an `EditionError` when there is no such variant or version. */
export async function readEdition(id: string, { editionId, versionId }: WhichEdition = {}): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return null;
  const stored = (await readDoc(id))?.stored;
  if (!stored) return null;
  if (editionId !== undefined || versionId === undefined) return viewOf(stored, editionOf(stored, editionId).id);
  const holder = stored.versions.find((version) => version.id === versionId);
  if (holder === undefined) throw new EditionError('No such version.', 404);
  return viewOf(stored, holder.editionId);
}

/** `readEdition`, the document alone. */
export const readStoryboard = async (id: string, which?: WhichEdition): Promise<StoryboardDoc | null> => (await readEdition(id, which))?.doc ?? null;

/** For the page: the variant with this id, else the first that is not archived. */
export async function openEdition(id: string, editionId?: string): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return null;
  const stored = (await readDoc(id))?.stored;
  if (!stored) return null;
  return viewOf(stored, editionId === undefined ? (stored.editions.find(isActive) ?? editionOf(stored)).id : editionOf(stored, editionId).id);
}

/** Every variant with its document, in the order they were made; null for a bad id or none. */
export async function readEditions(id: string): Promise<{ doc: StoryboardDoc; summary: EditionSummary }[] | null> {
  if (!STORYBOARD_ID.test(id)) return null;
  const stored = (await readDoc(id))?.stored;
  return stored ? editionSummaries(stored).map((summary) => ({ doc: editionDoc(stored, summary.id), summary })) : null;
}

/** The versions of all variants, oldest first: what earlier runs of the storyboard cost. */
export async function readAllVersions(id: string): Promise<StoryboardVersion[]> {
  return STORYBOARD_ID.test(id) ? ((await readDoc(id))?.stored.versions.map(plainVersion) ?? []) : [];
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
    await inQueue(id, () => writeDoc(id, storedFromDoc(doc), null));
    return doc;
  }
  throw new Error('No free storyboard id');
}

/**
 * Autosave: never touches the versions or which one is current, so a late save cannot undo a new version. The next
 * document takes the edit's five fields only (`withEditionEdit`), so a caller that passes more cannot overwrite `versions`, `id` or `createdAt`.
 * With `knownVersionId` the notes and approvals of later versions stay: the page that saves has not seen them.
 */
export function updateStoryboard(id: string, edit: StoryboardSave, now: Date = new Date(), editionId?: string): Promise<UpdateResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<UpdateResult> => {
    const held = await readDoc(id);
    if (!held) return { kind: 'missing' };
    const edition = editionOf(held.stored, editionId).id;
    const next: StoredStoryboard = { ...withEditionEdit(held.stored, edition, edit), updatedAt: now.toISOString() };
    await writeDoc(id, next, held.oldSchema);
    return { kind: 'ok', value: editionDoc(next, edition) };
  });
}

/** *Restore*: makes an earlier version the current one of its variant. Unknown version: `unknown-version`. */
export function restoreVersion(id: string, versionId: string, now: Date = new Date()): Promise<StoryboardWrite<StoryboardDoc>> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<StoryboardWrite<StoryboardDoc>> => {
    const held = await readDoc(id);
    if (!held) return { kind: 'missing' };
    const edition = held.stored.versions.find((version) => version.id === versionId)?.editionId;
    if (edition === undefined) return { kind: 'unknown-version' };
    const next: StoredStoryboard = { ...withEdition(held.stored, edition, { currentVersionId: versionId }), updatedAt: now.toISOString() };
    await writeDoc(id, next, held.oldSchema);
    return { kind: 'ok', value: editionDoc(next, edition) };
  });
}

/** Every file a version points to. */
const filesOf = ({ answerFile, projectFile, promptFile }: StoryboardVersion): string[] => [answerFile, projectFile, promptFile].filter((file) => file !== null);

/**
 * *Delete all versions*: takes the versions of one variant away with their files, notes and approvals. `newestId` is the
 * newest one the author was asked about: when the variant has another by now, nothing is deleted.
 * The document goes first: a file that cannot be deleted then belongs to nothing, and as no id is given twice, it is never read again.
 */
export function deleteVersions(id: string, newestId: string, now: Date = new Date(), editionId?: string): Promise<UpdateResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (): Promise<UpdateResult> => {
    const held = await readDoc(id);
    if (!held) return { kind: 'missing' };
    const edition = editionOf(held.stored, editionId).id;
    const { versions } = editionDoc(held.stored, edition);
    if (versions.at(-1)?.id !== newestId) throw new EditionError('The versions have changed since this page was loaded, so nothing was deleted. Reload the page.', 409);
    const next: StoredStoryboard = { ...withoutVersions(held.stored, edition), updatedAt: now.toISOString() };
    await writeDoc(id, next, held.oldSchema);
    await Promise.allSettled(versions.flatMap(filesOf).map((file) => removeFile(path.join(folderOf(id), file))));
    return { kind: 'ok', value: editionDoc(next, edition) };
  });
}

/** The next free number, over all variants and also after versions were deleted, so no file of a version is ever written over. */
const nextVersionId = (stored: StoredStoryboard): string => `v${lastVersionOf(stored) + 1}`;
const nextEditionId = (editions: readonly StoryEdition[]): string => `e${Math.max(0, ...editions.map(({ id }) => Number(id.slice(1)))) + 1}`;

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
 * The variant is the one named, else that of the base version, else the only one.
 */
export function addVersion(
  id: string,
  version: NewVersion,
  now: Date = new Date(),
  carry?: CarryMarks,
  editionId?: string,
): Promise<AddVersionResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  const checked = checkedProject(version.project);
  if (!checked.ok) return Promise.resolve({ kind: 'invalid-project', issue: checked.issue });
  return inQueue(id, async (): Promise<AddVersionResult> => {
    const held = await readDoc(id);
    if (!held) return { kind: 'missing' };
    const { stored } = held;
    const edition = editionId ?? stored.versions.find((earlier) => earlier.id === version.basedOn)?.editionId ?? (version.basedOn === undefined ? editionOf(stored).id : undefined);
    if (edition === undefined) return { kind: 'unknown-version' };
    const doc = editionDoc(stored, editionOf(stored, edition).id);
    if (version.basedOn !== undefined && !doc.versions.some((earlier) => earlier.id === version.basedOn)) return { kind: 'unknown-version' };
    if (doc.versions.length >= MAX_VERSIONS) return { kind: 'full' };
    const versionId = nextVersionId(stored);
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
    const withVersion: StoredStoryboard = { ...withEdition(stored, edition, { currentVersionId: versionId }), versions: [...stored.versions, { ...record, editionId: edition }], updatedAt: now.toISOString() };
    const next = withEditionMarks(withVersion, edition, marksAfter(doc, version, versionId, now, carry));
    storedStoryboardSchema.parse(next);
    await writeFileAtomic(path.join(folder, record.answerFile), version.answer);
    if (record.projectFile !== null) await writeFileAtomic(path.join(folder, record.projectFile), jsonText(checked.project));
    if (record.promptFile !== null) await writeFileAtomic(path.join(folder, record.promptFile), jsonText(version.prompt));
    await writeDoc(id, next, held.oldSchema);
    return { kind: 'ok', value: { doc: editionDoc(next, edition), version: record } };
  });
}

/** Copies the files of a version for its copy; the record of the copy. */
async function copyVersion(id: string, source: StoredVersion, versionId: string, editionId: string, now: Date): Promise<StoredVersion> {
  const { basedOn: _basedOn, update: _update, kept: _kept, ...rest } = source;
  const copied = async (file: string): Promise<string> => {
    const name = file.replace(source.id, versionId);
    await copyFile(path.join(folderOf(id), file), path.join(folderOf(id), name));
    return name;
  };
  return {
    ...rest,
    id: versionId,
    editionId,
    createdAt: now.toISOString(),
    mode: 'copy',
    copiedFrom: source.id,
    answerFile: await copied(source.answerFile),
    projectFile: source.projectFile === null ? null : await copied(source.projectFile),
    promptFile: source.promptFile === null ? null : await copied(source.promptFile),
    costUsd: 0,
    seconds: 0,
  };
}

/** The key frames a new variant starts with; throws when there are none in this shape. */
function copySource(stored: StoredStoryboard, from: StoryEdition, shape: NewEdition['shape']): StoredVersion {
  const source = keyFramesVersion(stored.versions.filter(({ editionId }) => editionId === from.id), from.currentVersionId);
  if (source === null) throw new EditionError(`"${from.name}" has no key frames to start with.`, 400);
  if (layoutOfVersion(source).shape !== shape) throw new EditionError('Key frames cannot change their shape: start without them.', 400);
  return source;
}

/** The storyboard with a new variant: the settings and layouts of another in a shape, the shared look or a copy of the other's as its own, and with `copy` its key frames with their notes and approvals. */
export function createEdition(id: string, { name, from, shape, start, look }: NewEdition, now: Date = new Date()): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve(null);
  return inQueue(id, async () => {
    const held = await readDoc(id);
    if (!held) return null;
    const stored = look === 'shared' ? withSharedLookOf(held.stored, editionOf(held.stored, from).id) : held.stored;
    if (stored.editions.length >= MAX_EDITIONS) throw new EditionError(`A storyboard holds at most ${MAX_EDITIONS} variants, archived ones included.`, 409);
    const base = editionOf(stored, from);
    const editionId = nextEditionId(stored.editions);
    const format = { ...base.settings.format, shape };
    const at = now.toISOString();
    const edition: StoryEdition = { id: editionId, name, createdAt: at, settings: { ...base.settings, format }, ...(look === 'own' ? { look: base.look ?? stored.look } : {}), stagings: base.stagings, currentVersionId: null };
    const empty: StoredStoryboard = { ...stored, editions: [...stored.editions, edition], updatedAt: at };
    let next = empty;
    if (start === 'copy') {
      const source = copySource(stored, base, shape);
      const versionId = nextVersionId(stored);
      const version = await copyVersion(id, source, versionId, editionId, now);
      const withVersion = { ...withEdition(empty, editionId, { currentVersionId: versionId }), versions: [...stored.versions, version] };
      next = withEditionMarks(withVersion, editionId, {
        notes: notesOf(stored.notes, source.id).map((note) => ({ ...note, id: newNoteId(), versionId })),
        approvals: approvalsOf(stored.approvals, source.id).map((approval) => ({ ...approval, versionId })),
      });
    }
    await writeDoc(id, next, held.oldSchema);
    return viewOf(next, editionId);
  });
}

/** Renames a variant, archives it or brings it back, or gives it a look of its own or the shared one. The last one that is not archived stays. */
export function changeEdition(id: string, editionId: string, change: EditionChange, now: Date = new Date()): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve(null);
  return inQueue(id, async () => {
    const held = await readDoc(id);
    if (!held) return null;
    const { stored } = held;
    const edition = editionOf(stored, editionId);
    const at = now.toISOString();
    if ('isArchived' in change && change.isArchived && !stored.editions.some((other) => other.id !== editionId && isActive(other))) {
      throw new EditionError('This is the only variant that is not archived, so it stays.', 409);
    }
    const changed =
      'name' in change
        ? withEdition(stored, editionId, { name: change.name })
        : 'isArchived' in change
          ? withEdition(stored, editionId, { archivedAt: change.isArchived ? (edition.archivedAt ?? at) : undefined })
          : withOwnLook(stored, editionId, change.hasOwnLook);
    const next = { ...changed, updatedAt: at };
    await writeDoc(id, next, held.oldSchema);
    return viewOf(next, editionId);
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
  const found = (await readDoc(id))?.stored.versions.find((candidate) => candidate.id === versionId);
  if (!found) return null;
  const version = plainVersion(found);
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
