import { randomUUID } from 'node:crypto';
import { carriedTextSteps, parseAnswer, validateProject, type Project, type TextStep } from '@visual-flow/story-core';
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
  type StoryboardEdit,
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
import { textStepsOf, withTextStepsOf } from '@/lib/version-text-edits';
import { withAuthorWords } from './author-words';
import { EditionError } from './edition-error';
import { jsonText } from './files';
import { createQueue } from './queue';
import { mergedSave } from './save-conflict';
import { retryStale, storyStore, type NewVersionContent, type StoryStore } from './story-store';

/**
 * Storyboards: what one is and how it changes. Where they are kept is behind `storyStore()` (ADR-023): files in
 * development, the database of the person's workspace on a hosted site.
 * The document holds all variants of the story (ADR-016); every function here works on one of them and hands it out as a
 * `StoryboardDoc`. Without the name of a variant a storyboard must have only one: else a page that is open while another
 * variant comes and goes would write into the wrong one.
 * Every id is checked before a store is asked; file names are made from the version id.
 */
const SUFFIX_LENGTH = 6;
const MAX_ID_TRIES = 3;
const MAX_SLUG_LENGTH = 40;

export type StoryboardWrite<T> = { kind: 'ok'; value: T } | { kind: 'missing' } | { kind: 'unknown-version' };
type UpdateResult = Exclude<StoryboardWrite<StoryboardDoc>, { kind: 'unknown-version' }>;
/** A new version is refused when the storyboard already holds `MAX_VERSIONS`, and when its project is not a story (`issue`: the first problem). */
export type AddVersionResult = StoryboardWrite<{ doc: StoryboardDoc; version: StoryboardVersion }> | { kind: 'full' } | { kind: 'invalid-project'; issue: string };

const queue = createQueue('visualstory.storyboard-queues');

/** Changes of one storyboard run one after the other; one that another server overtook starts again. */
const inQueue = <T>(id: string, change: (store: StoryStore) => Promise<T>): Promise<T> =>
  queue(id, async () => {
    const store = await storyStore();
    return retryStale(() => change(store));
  });

/** A document as read; `oldSchema`: the older form it is kept in. */
interface Held {
  stored: StoredStoryboard;
  oldSchema: OldSchema;
  revision: number;
}

function heldOf(id: string, document: unknown, revision: number): Held {
  const held = readStored(document);
  // A copied folder holds a document of another storyboard: damaged, so no write can land in the original.
  if (held.stored.id !== id) throw new Error('The document does not belong to this storyboard');
  return { ...held, revision };
}

/** The document of a storyboard, checked. Throws when it can't be read or is damaged. */
async function readDoc(id: string, from?: StoryStore): Promise<Held | null> {
  const found = await (from ?? (await storyStore())).read(id);
  return found === null ? null : heldOf(id, found.document, found.revision);
}

/** Saves the document with the content of the versions it newly lists, after proving that it reads back. */
async function writeDoc(store: StoryStore, id: string, stored: StoredStoryboard, held: Held, added: readonly NewVersionContent[] = []): Promise<void> {
  const checked = storedStoryboardSchema.parse(stored);
  if (checked.id !== id) throw new Error('The document does not belong to this storyboard');
  await store.save(checked, held, added);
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

/** When the storyboard was last changed, without reading all of it; null for a bad id or none. */
export async function storyboardTime(id: string): Promise<string | null> {
  return STORYBOARD_ID.test(id) ? (await storyStore()).readTime(id) : null;
}

/** Newest change first. A document that does not read is left out. */
export async function listStoryboards(): Promise<StoryboardSummary[]> {
  const summaries: StoryboardSummary[] = [];
  for (const { id, document } of await (await storyStore()).readAll()) {
    try {
      const { name, updatedAt, scenes, versions, editions } = heldOf(id, document, 0).stored;
      summaries.push({ id, name, updatedAt, scenes: scenes.length, versions: versions.length, editions: editions.filter(isActive).map((edition) => edition.name) });
    } catch {
      // It stays out of the list.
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

/** `content`: what the storyboard starts with instead of the default settings and no scenes. Wrong content throws before anything is made. */
export async function createStoryboard(
  name: string,
  now: Date = new Date(),
  random: () => string = defaultRandom,
  content: Partial<Pick<StoryboardDoc, 'settings' | 'scenes'>> = {},
): Promise<StoryboardDoc> {
  const store = await storyStore();
  const slug = slugOf(name);
  for (let attempt = 0; attempt < MAX_ID_TRIES; attempt += 1) {
    const id = `${slug}-${random().slice(0, SUFFIX_LENGTH)}`;
    if (!STORYBOARD_ID.test(id)) continue;
    const doc: StoryboardDoc = { ...newStoryboard(id, name, now), ...content };
    if (await store.create(storedStoryboardSchema.parse(storedFromDoc(doc)))) return doc;
  }
  throw new Error('No free storyboard id');
}

/** Reads one variant, saves what `saveOf` makes of it (`hasOwnLook`: its look is its own) and hands it out again, all in the queue of the storyboard. */
function saveEdit(id: string, saveOf: (doc: StoryboardDoc, hasOwnLook: boolean) => StoryboardSave, now: Date, editionId: string | undefined): Promise<UpdateResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (store): Promise<UpdateResult> => {
    const held = await readDoc(id, store);
    if (!held) return { kind: 'missing' };
    const { id: edition, look } = editionOf(held.stored, editionId);
    const next: StoredStoryboard = { ...withEditionEdit(held.stored, edition, saveOf(editionDoc(held.stored, edition), look !== undefined)), updatedAt: now.toISOString() };
    await writeDoc(store, id, next, held);
    return { kind: 'ok', value: editionDoc(next, edition) };
  });
}

/**
 * Autosave: never touches the versions or which one is current, so a late save cannot undo a new version. The next
 * document takes the edit's five fields only (`withEditionEdit`), so a caller that passes more cannot overwrite `versions`, `id` or `createdAt`.
 * With `base` only what the page changed is saved, merged with the document of its turn; a `SaveConflict` is thrown, and
 * nothing saved, when somebody else changed the same part. Without it the edit replaces everything, but with
 * `knownVersionId` the notes and approvals of later versions stay: the page that saves has not seen them.
 */
export function updateStoryboard(id: string, edit: StoryboardSave, now: Date = new Date(), editionId?: string): Promise<UpdateResult> {
  return saveEdit(id, (doc, hasOwnLook) => mergedSave(edit, doc, hasOwnLook), now, editionId);
}

/**
 * Changes only what `change` gives back, made from the document as it is when its turn comes, so a change of one field never
 * writes back old values of the others. `change` is pure: it runs again when another server was faster. What it throws comes out, and nothing is saved.
 * The stored text edits stay unless `change` gives some.
 */
export function editStoryboard(id: string, change: (doc: StoryboardDoc) => Partial<StoryboardEdit>, now: Date = new Date(), editionId?: string): Promise<UpdateResult> {
  const saveOf = (doc: StoryboardDoc): StoryboardSave => {
    const { name, settings, scenes, notes, approvals } = doc;
    return { name, settings, scenes, notes, approvals, ...change(doc) };
  };
  return saveEdit(id, saveOf, now, editionId);
}

/** *Restore*: makes an earlier version the current one of its variant. Unknown version: `unknown-version`. */
export function restoreVersion(id: string, versionId: string, now: Date = new Date()): Promise<StoryboardWrite<StoryboardDoc>> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (store): Promise<StoryboardWrite<StoryboardDoc>> => {
    const held = await readDoc(id, store);
    if (!held) return { kind: 'missing' };
    const edition = held.stored.versions.find((version) => version.id === versionId)?.editionId;
    if (edition === undefined) return { kind: 'unknown-version' };
    const next: StoredStoryboard = { ...withEdition(held.stored, edition, { currentVersionId: versionId }), updatedAt: now.toISOString() };
    await writeDoc(store, id, next, held);
    return { kind: 'ok', value: editionDoc(next, edition) };
  });
}

/**
 * *Delete all versions*: takes the versions of one variant away with their content, notes and approvals. `newestId` is the
 * newest one the author was asked about: when the variant has another by now, nothing is deleted.
 * The document goes first: content that cannot be deleted then belongs to nothing, and as no id is given twice, it is never read again.
 */
export function deleteVersions(id: string, newestId: string, now: Date = new Date(), editionId?: string): Promise<UpdateResult> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve({ kind: 'missing' });
  return inQueue(id, async (store): Promise<UpdateResult> => {
    const held = await readDoc(id, store);
    if (!held) return { kind: 'missing' };
    const edition = editionOf(held.stored, editionId).id;
    const { versions } = editionDoc(held.stored, edition);
    if (versions.at(-1)?.id !== newestId) throw new EditionError('The versions have changed since this page was loaded, so nothing was deleted. Reload the page.', 409);
    const next: StoredStoryboard = { ...withoutVersions(held.stored, edition), updatedAt: now.toISOString() };
    await writeDoc(store, id, next, held);
    await store.removeVersions(id, versions).catch(() => undefined);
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

/** The text edits of the base version that still fit the new one, as the document has them now: also those made during the run. */
function carriedSteps({ textEdits }: StoryboardDoc, { basedOn, answer }: NewVersion, project: Project | null): TextStep[] {
  if (basedOn === undefined || project === null) return [];
  return carriedTextSteps({ project, answer: parseAnswer(answer) }, textStepsOf(textEdits, basedOn));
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
  return inQueue(id, async (store): Promise<AddVersionResult> => {
    const held = await readDoc(id, store);
    if (!held) return { kind: 'missing' };
    const { stored } = held;
    const edition = editionId ?? stored.versions.find((earlier) => earlier.id === version.basedOn)?.editionId ?? (version.basedOn === undefined ? editionOf(stored).id : undefined);
    if (edition === undefined) return { kind: 'unknown-version' };
    const doc = editionDoc(stored, editionOf(stored, edition).id);
    if (version.basedOn !== undefined && !doc.versions.some((earlier) => earlier.id === version.basedOn)) return { kind: 'unknown-version' };
    if (doc.versions.length >= MAX_VERSIONS) return { kind: 'full' };
    const versionId = nextVersionId(stored);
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
    const steps = carriedSteps(doc, version, checked.project);
    const marks = marksAfter(doc, version, versionId, now, carry);
    const next = withEditionMarks(withVersion, edition, { ...marks, ...(steps.length > 0 ? { textEdits: withTextStepsOf(doc.textEdits, versionId, steps) } : {}) });
    const content = {
      answer: version.answer,
      project: checked.project === null ? null : jsonText(checked.project),
      prompt: version.prompt === undefined ? null : jsonText(version.prompt),
    };
    await writeDoc(store, id, next, held, [{ version: record, content }]);
    return { kind: 'ok', value: { doc: editionDoc(next, edition), version: record } };
  });
}

/** The record and the content of a copy of a version; throws when something of the original is missing. */
async function copyVersion(store: StoryStore, id: string, source: StoredVersion, versionId: string, editionId: string, now: Date): Promise<{ version: StoredVersion; content: NewVersionContent['content'] }> {
  const { basedOn: _basedOn, update: _update, kept: _kept, ...rest } = source;
  const renamed = (file: string): string => file.replace(source.id, versionId);
  const { answer, project, prompt } = await store.readVersion(id, source);
  if (answer === null || (source.projectFile !== null && project === null) || (source.promptFile !== null && prompt === null)) throw new Error('A part of the version is missing');
  const version: StoredVersion = {
    ...rest,
    id: versionId,
    editionId,
    createdAt: now.toISOString(),
    mode: 'copy',
    copiedFrom: source.id,
    answerFile: renamed(source.answerFile),
    projectFile: source.projectFile === null ? null : renamed(source.projectFile),
    promptFile: source.promptFile === null ? null : renamed(source.promptFile),
    costUsd: 0,
    seconds: 0,
  };
  return { version, content: { answer, project, prompt } };
}

/** The key frames a new variant starts with; throws when there are none in this shape. */
function copySource(stored: StoredStoryboard, from: StoryEdition, shape: NewEdition['shape']): StoredVersion {
  const source = keyFramesVersion(stored.versions.filter(({ editionId }) => editionId === from.id), from.currentVersionId);
  if (source === null) throw new EditionError(`"${from.name}" has no key frames to start with.`, 400);
  if (layoutOfVersion(source).shape !== shape) throw new EditionError('Key frames cannot change their shape: start without them.', 400);
  return source;
}

/** The storyboard with a new variant: the settings and layouts of another in a shape, the shared look or a copy of the other's as its own, and with `copy` its key frames with their notes, approvals and text edits. */
export function createEdition(id: string, { name, from, shape, start, look }: NewEdition, now: Date = new Date()): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve(null);
  return inQueue(id, async (store) => {
    const held = await readDoc(id, store);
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
    const added: NewVersionContent[] = [];
    if (start === 'copy') {
      const source = copySource(stored, base, shape);
      const versionId = nextVersionId(stored);
      const { version, content } = await copyVersion(store, id, source, versionId, editionId, now);
      added.push({ version, content });
      const withVersion = { ...withEdition(empty, editionId, { currentVersionId: versionId }), versions: [...stored.versions, version] };
      next = withEditionMarks(withVersion, editionId, {
        notes: notesOf(stored.notes, source.id).map((note) => ({ ...note, id: newNoteId(), versionId })),
        approvals: approvalsOf(stored.approvals, source.id).map((approval) => ({ ...approval, versionId })),
        textEdits: withTextStepsOf([], versionId, textStepsOf(stored.textEdits, source.id)),
      });
    }
    await writeDoc(store, id, next, held, added);
    return viewOf(next, editionId);
  });
}

/** Renames a variant, archives it or brings it back, or gives it a look of its own or the shared one. The last one that is not archived stays. */
export function changeEdition(id: string, editionId: string, change: EditionChange, now: Date = new Date()): Promise<EditionView | null> {
  if (!STORYBOARD_ID.test(id)) return Promise.resolve(null);
  return inQueue(id, async (store) => {
    const held = await readDoc(id, store);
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
    await writeDoc(store, id, next, held);
    return viewOf(next, editionId);
  });
}

/** The stored project, checked as on the way in; a project that does not pass is damaged. */
function readProject(text: string): Project {
  const checked = validateProject(JSON.parse(text));
  if (!checked.ok) throw new Error('The stored project is damaged');
  return checked.project;
}

export interface VersionRead {
  version: StoryboardVersion;
  answer: string | null;
  project: Project | null;
  prompt: PromptRecord | null;
}

/** A version as a run made it, with the text edits of the author beside it; null for a bad id or none. */
export async function readStoredVersion(id: string, versionId: string): Promise<(VersionRead & { textSteps: readonly TextStep[] }) | null> {
  if (!STORYBOARD_ID.test(id) || !VERSION_ID.test(versionId)) return null;
  const store = await storyStore();
  const stored = (await readDoc(id, store))?.stored;
  const found = stored?.versions.find((candidate) => candidate.id === versionId);
  if (!stored || !found) return null;
  const version = plainVersion(found);
  const { answer, project: projectText, prompt: promptText } = await store.readVersion(id, version);
  return {
    version,
    answer,
    project: projectText === null ? null : readProject(projectText),
    prompt: promptText === null ? null : promptRecordSchema.parse(JSON.parse(promptText)),
    textSteps: textStepsOf(stored.textEdits, versionId),
  };
}

/**
 * A version as runs work with it: the project and the answer have the words the author wrote by hand (TE), as far as the
 * answer can hold them and they pass its checks (`withAuthorWords`). Looks and places stay steps, which `addVersion` copies to the new version.
 */
export async function readVersion(id: string, versionId: string): Promise<VersionRead | null> {
  const read = await readStoredVersion(id, versionId);
  if (read === null) return null;
  const { textSteps, ...version } = read;
  if (version.project === null || version.answer === null || textSteps.length === 0) return version;
  const original = parseAnswer(version.answer);
  const { project, answer } = withAuthorWords(version.version, version.project, original, textSteps);
  return { ...version, project, answer: answer === original ? version.answer : JSON.stringify(answer, null, 2) };
}
