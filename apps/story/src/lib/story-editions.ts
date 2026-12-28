import { stagingSchema, type Staging } from '@visual-flow/story-core';
import { z } from 'zod';
import type { StoryGoal } from '@/lib/guide-presets';
import { layoutOfVersion, type StoryShape } from '@/lib/story-format';
import {
  STORYBOARD_ID,
  STORYBOARD_SCHEMA,
  currentVersionSchema,
  goalSchema,
  nameSchema,
  sceneSchema,
  settingsSchema,
  storyboardApprovalSchema,
  storyboardDocSchema,
  storyboardNoteSchema,
  storyboardVersionSchema,
  textEditsSchema,
  uniqueIds,
  type StoryboardApproval,
  type StoryboardDoc,
  type StoryboardNote,
  type StoryboardSave,
  type StoryboardScene,
  type StoryboardSettings,
  type StoryboardVersion,
} from '@/lib/storyboard-doc';
import { withLaterMarks } from '@/lib/storyboard-notes';
import { MAX_VERSION_NUMBER, SCENE_ID } from '@/lib/version-record';
import type { VersionTextEdits } from '@/lib/version-text-edits';
import { isSameLook, lookOf, type StoryLook } from '@/lib/story-look';
import { versionNameIn } from '@/lib/version-names';

/**
 * A storyboard as it is stored: one script, one look, and its variants (SV, ADR-016, ADR-017). The studio says *Variant*, the code `edition`,
 * as `variant` is the look of an element (ADR-011). Everything else works with one variant in the shape of
 * `StoryboardDoc`: only `editionDoc` decides which words a variant has. Pure and client-safe.
 */

export const STORED_SCHEMA = 3;
/** Variants, each with a copy of the look. */
const COPIED_LOOKS_SCHEMA = 2;
export const EDITION_ID = /^e[1-9][0-9]{0,3}$/;
/** Archived ones count. */
export const MAX_EDITIONS = 12;
export const EDITION_NAME_LIMIT = 60;
const FIRST_EDITION = 'e1';
/** The name of the variant a storyboard starts with; seen once there is a second. */
export const FIRST_EDITION_NAME = 'Original';

/** What is always a variant's own. */
export type EditionSettings = Pick<StoryboardSettings, 'format' | 'model'>;

export interface StoryEdition {
  /** 'e1', 'e2', …; never used again. */
  id: string;
  name: string;
  createdAt: string;
  archivedAt?: string;
  settings: EditionSettings;
  /** Its own look; omitted: the one all variants share. */
  look?: StoryLook;
  /** The layouts of scenes that have one of their own, by scene id. */
  stagings: Record<string, Staging>;
  currentVersionId: string | null;
  /** The variant whose key frames are the content to adapt: the same story for another screen (ADR-025). Omitted: its pictures are made from the script alone. */
  adaptedFrom?: string;
}

/** A scene as all variants share it. */
export type ScriptScene = Omit<StoryboardScene, 'staging'>;
export type StoredVersion = StoryboardVersion & { editionId: string };

export interface StoredStoryboard {
  schema: typeof STORED_SCHEMA;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  goal: StoryGoal;
  /** The look of every variant without its own. */
  look: StoryLook;
  scenes: ScriptScene[];
  editions: StoryEdition[];
  /** Of all variants, in the order they were made; ids are unique in the storyboard. */
  versions: StoredVersion[];
  /** The highest version number given when versions were last deleted, so that no id is given twice; omitted: none was ever deleted. */
  lastVersion?: number;
  /** Of all versions; one that names no version of the storyboard belongs to the first variant. */
  notes: StoryboardNote[];
  approvals: StoryboardApproval[];
  /** Of all versions; omitted: none. */
  textEdits?: VersionTextEdits[];
}

/** What the studio lists of a variant. */
export interface EditionSummary {
  id: string;
  name: string;
  isArchived: boolean;
  shape: StoryShape;
  look: StoryLook;
  /** False: the look is the one the variants share. */
  hasOwnLook: boolean;
  versions: number;
  /** The version a new variant can start with; null: it has no key frames yet. */
  keyFramesId: string | null;
  /** Their shape, which may be another than `shape` when the format was changed since. */
  keyFramesShape: StoryShape | null;
  /** How the key frames are called on the page, such as `v2`; omitted: it has none. */
  keyFramesName?: string;
  /** The variant whose key frames its runs adapt; omitted: none. */
  adaptedFrom?: string;
}

/** A variant and how it stands against the script. */
export interface EditionState extends EditionSummary {
  /** How many scenes are new, changed or gone since its key frames were made; null: not known, or it has none. */
  outdated: number | null;
  /** Its key frames were made in another look than it has now; null: not known, or it has none. */
  isLookNew: boolean | null;
}

/** The version whose key frames count: the wanted one, or the newest; null without any. An animated draft has key frames too (ADR-022). */
export function keyFramesVersion<V extends Pick<StoryboardVersion, 'id'>>(versions: readonly V[], wantedId: string | null): V | null {
  return versions.find(({ id }) => id === wantedId) ?? versions.at(-1) ?? null;
}

export const isActive = ({ archivedAt }: StoryEdition): boolean => archivedAt === undefined;

/** The parts of a summary that follow from the settings and versions of a variant. */
export function editionFacts({ format }: Pick<StoryboardSettings, 'format'>, versions: readonly StoryboardVersion[], currentVersionId: string | null): Omit<EditionSummary, 'id' | 'name' | 'isArchived' | 'look' | 'hasOwnLook' | 'adaptedFrom'> {
  const source = keyFramesVersion(versions, currentVersionId);
  return { shape: format.shape, versions: versions.length, keyFramesId: source?.id ?? null, keyFramesShape: source && layoutOfVersion(source).shape, ...(source === null ? {} : { keyFramesName: versionNameIn(versions)(source.id) }) };
}

export function editionSummaries({ look, editions, versions }: Pick<StoredStoryboard, 'look' | 'editions' | 'versions'>): EditionSummary[] {
  return editions.map((edition) => {
    const own = versions.filter(({ editionId }) => editionId === edition.id);
    return { id: edition.id, name: edition.name, isArchived: !isActive(edition), look: edition.look ?? look, hasOwnLook: edition.look !== undefined, ...(edition.adaptedFrom === undefined ? {} : { adaptedFrom: edition.adaptedFrom }), ...editionFacts(edition.settings, own, edition.currentVersionId) };
  });
}

const numberOf = (versionId: string): number => Number(versionId.slice(1));

/** The highest version number given so far, those of deleted versions counted; 0: none. */
export const lastVersionOf = ({ versions, lastVersion = 0 }: Pick<StoredStoryboard, 'versions' | 'lastVersion'>): number => Math.max(lastVersion, ...versions.map(({ id }) => numberOf(id)));

/** Whether there was a version with this id, which is deleted now. */
const isDeleted = ({ versions, lastVersion = 0 }: Pick<StoredStoryboard, 'versions' | 'lastVersion'>, versionId: string): boolean => numberOf(versionId) <= lastVersion && !versions.some(({ id }) => id === versionId);

/** Whether a mark of this version belongs to the variant. */
function belongsTo({ editions, versions }: Pick<StoredStoryboard, 'editions' | 'versions'>, editionId: string): (mark: { versionId?: string }) => boolean {
  const editionOf = new Map(versions.map((version) => [version.id, version.editionId]));
  const first = editions[0]?.id;
  return ({ versionId = '' }) => (editionOf.get(versionId) ?? first) === editionId;
}

/** The field with these text edits; none for an empty list, so a storyboard without edits is stored as before there were any. */
const someTextEdits = (textEdits: VersionTextEdits[]): Pick<StoryboardDoc, 'textEdits'> => (textEdits.length === 0 ? {} : { textEdits });

export const plainVersion = ({ editionId: _editionId, ...version }: StoredVersion): StoryboardVersion => version;

/** One variant as the document the studio and the runs work with: the shared script and goal, the shared look or its own, its own settings, layouts, versions and marks. Throws for an unknown variant. */
export function editionDoc(stored: StoredStoryboard, editionId: string): StoryboardDoc {
  const edition = stored.editions.find(({ id }) => id === editionId);
  if (edition === undefined) throw new Error('No such variant');
  const isOwn = belongsTo(stored, editionId);
  return {
    schema: STORYBOARD_SCHEMA,
    id: stored.id,
    name: stored.name,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    settings: { goal: stored.goal, ...(edition.look ?? stored.look), ...edition.settings },
    scenes: stored.scenes.map((scene) => {
      const staging = Object.hasOwn(edition.stagings, scene.id) ? edition.stagings[scene.id] : undefined;
      return staging === undefined ? scene : { ...scene, staging };
    }),
    versions: stored.versions.filter((version) => version.editionId === editionId).map(plainVersion),
    currentVersionId: edition.currentVersionId,
    notes: stored.notes.filter(isOwn),
    approvals: stored.approvals.filter(isOwn),
    ...someTextEdits((stored.textEdits ?? []).filter(isOwn)),
  };
}

const ownSettings = ({ format, model }: StoryboardSettings): EditionSettings => ({ format, model });
const withoutStaging = ({ staging: _staging, ...scene }: StoryboardScene): ScriptScene => scene;
const stagingsOf = (scenes: readonly StoryboardScene[]): Record<string, Staging> => Object.fromEntries(scenes.flatMap(({ id, staging }) => (staging === undefined ? [] : [[id, staging]])));

/** The storyboard with the marks of one variant replaced; those of the others stay as they are, and so do its text edits when none are given. */
export function withEditionMarks(stored: StoredStoryboard, editionId: string, { notes, approvals, textEdits }: Pick<StoryboardDoc, 'notes' | 'approvals' | 'textEdits'>): StoredStoryboard {
  const isOwn = belongsTo(stored, editionId);
  const { textEdits: kept = [], ...rest } = stored;
  return {
    ...rest,
    notes: [...stored.notes.filter((note) => !isOwn(note)), ...notes],
    approvals: [...stored.approvals.filter((approval) => !isOwn(approval)), ...approvals],
    ...someTextEdits(textEdits === undefined ? kept : [...kept.filter((edits) => !isOwn(edits)), ...textEdits]),
  };
}

/** The storyboard with one variant changed. */
export const withEdition = (stored: StoredStoryboard, editionId: string, change: Partial<Omit<StoryEdition, 'id'>>): StoredStoryboard => ({
  ...stored,
  editions: stored.editions.map((edition) => (edition.id === editionId ? { ...edition, ...change } : edition)),
});

/** The storyboard without the versions of one variant, and without their notes and approvals. The variant itself, the script and the other variants stay; a copy made from a deleted version keeps its `copiedFrom`. */
export function withoutVersions(stored: StoredStoryboard, editionId: string): StoredStoryboard {
  const isOwn = belongsTo(stored, editionId);
  const stays = (mark: { versionId?: string }): boolean => mark.versionId === undefined || !isOwn(mark);
  const { textEdits = [], ...rest } = stored;
  return {
    ...withEdition(rest, editionId, { currentVersionId: null }),
    versions: stored.versions.filter((version) => version.editionId !== editionId),
    lastVersion: lastVersionOf(stored),
    notes: stored.notes.filter(stays),
    approvals: stored.approvals.filter(stays),
    ...someTextEdits(textEdits.filter(stays)),
  };
}

/**
 * An autosave of `editionDoc`, put back: name, goal and words into the storyboard, the look into the variant's own one or the
 * shared one, the rest into the variant. A look the page took for the other kind (`hasOwnLook`) is left out. Marks on
 * versions of other variants are not the page's to write and are left out, and so are marks on deleted versions, from a page that has not seen them go. The other variants keep the layouts of a scene that is
 * gone: a page with an older script can take a scene away for a moment, and no other scene ever gets its id.
 */
export function withEditionEdit(stored: StoredStoryboard, editionId: string, edit: StoryboardSave): StoredStoryboard {
  const { name, settings, scenes, knownVersionId } = edit;
  const doc = editionDoc(stored, editionId);
  const belongs = belongsTo(stored, editionId);
  const isOwn = (mark: { versionId?: string }): boolean => belongs(mark) && (mark.versionId === undefined || !isDeleted(stored, mark.versionId));
  const sent = { notes: edit.notes.filter(isOwn), approvals: edit.approvals.filter(isOwn), ...(edit.textEdits === undefined ? {} : { textEdits: edit.textEdits.filter(isOwn) }) };
  const marks = knownVersionId === undefined ? sent : withLaterMarks(sent, doc, knownVersionId);
  const own = stored.editions.find(({ id }) => id === editionId)?.look !== undefined;
  const look = edit.hasOwnLook === undefined || edit.hasOwnLook === own ? lookOf(settings) : null;
  const shared: StoredStoryboard = {
    ...stored,
    name,
    goal: settings.goal,
    ...(look === null || own ? {} : { look }),
    scenes: scenes.map(withoutStaging),
    editions: stored.editions.map((edition) => (edition.id === editionId ? { ...edition, settings: ownSettings(settings), ...(look === null || !own ? {} : { look }), stagings: stagingsOf(scenes) } : edition)),
  };
  return withEditionMarks(shared, editionId, marks);
}

/** A document with one variant only: a new storyboard, or one from before variants. */
export function storedFromDoc(doc: StoryboardDoc): StoredStoryboard {
  const edition: StoryEdition = {
    id: FIRST_EDITION,
    name: FIRST_EDITION_NAME,
    createdAt: doc.createdAt,
    settings: ownSettings(doc.settings),
    stagings: stagingsOf(doc.scenes),
    currentVersionId: doc.currentVersionId,
  };
  const { id, name, createdAt, updatedAt, notes, approvals, textEdits = [] } = doc;
  return {
    schema: STORED_SCHEMA,
    id,
    name,
    createdAt,
    updatedAt,
    goal: doc.settings.goal,
    look: lookOf(doc.settings),
    scenes: doc.scenes.map(withoutStaging),
    editions: [edition],
    versions: doc.versions.map((version) => ({ ...version, editionId: FIRST_EDITION })),
    notes,
    approvals,
    ...someTextEdits(textEdits),
  };
}

const isoTime = z.iso.datetime();
const editionIdSchema = z.string().regex(EDITION_ID);
export const editionNameSchema = z.string().trim().min(1).max(EDITION_NAME_LIMIT);

export const lookSchema: z.ZodType<StoryLook> = settingsSchema.pick({ style: true, pace: true, themeId: true, font: true });

const editionSchema: z.ZodType<StoryEdition> = z.strictObject({
  id: editionIdSchema,
  name: editionNameSchema,
  createdAt: isoTime,
  archivedAt: isoTime.optional(),
  settings: settingsSchema.pick({ format: true, model: true }),
  look: lookSchema.optional(),
  stagings: z.record(z.string().regex(SCENE_ID), stagingSchema),
  currentVersionId: currentVersionSchema,
  adaptedFrom: editionIdSchema.optional(),
});

const editionOfVersion = z.looseObject({ editionId: editionIdSchema });
/** A version with its variant. The version has a schema of its own, which allows no other field. */
const storedVersionSchema = z.unknown().transform((value, ctx): StoredVersion => {
  const owner = editionOfVersion.safeParse(value);
  if (!owner.success) {
    ctx.addIssue({ code: 'custom', message: 'A version belongs to a variant' });
    return z.NEVER;
  }
  const { editionId, ...rest } = owner.data;
  const version = storyboardVersionSchema.safeParse(rest);
  if (!version.success) {
    for (const { path, message } of version.error.issues) ctx.addIssue({ code: 'custom', path: [...path], message });
    return z.NEVER;
  }
  return { ...version.data, editionId };
});

/** What the parts cannot say. Each variant must read as a document, so the limits and links of versions hold in each. */
function checkEditions(stored: StoredStoryboard, ctx: z.RefinementCtx): void {
  const issue = (path: (string | number)[], message: string): void => ctx.addIssue({ code: 'custom', path, message });
  const ids = new Set(stored.editions.map(({ id }) => id));
  if (!stored.editions.some(isActive)) issue(['editions'], 'One variant must not be archived');
  if (stored.versions.some(({ editionId }) => !ids.has(editionId))) return issue(['versions'], 'A version belongs to one of the variants');
  stored.editions.forEach(({ id, adaptedFrom }, index) => {
    if (adaptedFrom !== undefined && (adaptedFrom === id || !ids.has(adaptedFrom))) issue(['editions', index, 'adaptedFrom'], 'A variant adapts another one of the storyboard');
  });
  const known = new Set(stored.versions.map(({ id }) => id));
  if (stored.versions.some(({ copiedFrom }) => copiedFrom !== undefined && !known.has(copiedFrom) && !isDeleted(stored, copiedFrom))) issue(['versions'], 'A copy is made from a version of the storyboard');
  stored.editions.forEach(({ id }, index) => {
    const read = storyboardDocSchema.safeParse(editionDoc(stored, id));
    if (!read.success) for (const { path, message } of read.error.issues) issue(['editions', index, ...path.map((part) => (typeof part === 'symbol' ? String(part) : part))], message);
  });
}

export const storedStoryboardSchema: z.ZodType<StoredStoryboard> = z
  .strictObject({
    schema: z.literal(STORED_SCHEMA),
    id: z.string().regex(STORYBOARD_ID),
    name: nameSchema,
    createdAt: isoTime,
    updatedAt: isoTime,
    goal: goalSchema,
    look: lookSchema,
    scenes: z.array(sceneSchema.omit({ staging: true })),
    editions: z.array(editionSchema).min(1).max(MAX_EDITIONS).refine(uniqueIds, 'Variant ids must be unique'),
    versions: z.array(storedVersionSchema).refine(uniqueIds, 'Version ids must be unique'),
    lastVersion: z.number().int().min(1).max(MAX_VERSION_NUMBER).optional(),
    notes: z.array(storyboardNoteSchema),
    approvals: z.array(storyboardApprovalSchema),
    textEdits: textEditsSchema.optional(),
  })
  .superRefine(checkEditions);

const isActiveCopy = z.object({ archivedAt: z.unknown().optional() });
/** The parts of a document with copied looks that change; the rest is checked in the form of now. */
const copiedLooksSchema = z.looseObject({ editions: z.array(z.looseObject({ settings: settingsSchema.omit({ goal: true }) })).min(1) });

/** The look most of them have; of several, the first. */
function commonLook(looks: readonly StoryLook[]): StoryLook | undefined {
  const count = (look: StoryLook): number => looks.filter((other) => isSameLook(look, other)).length;
  return looks.reduce<StoryLook | undefined>((best, look) => (best === undefined || count(look) > count(best) ? look : best), undefined);
}

/** From variants with a copy of the look each: the look most active ones have is the shared one, any other stays its variant's own. No variant looks different after it. */
function withSharedLook(value: unknown): unknown {
  const { editions, ...rest } = copiedLooksSchema.parse(value);
  const active = editions.filter((edition) => isActiveCopy.parse(edition).archivedAt === undefined);
  const look = commonLook((active.length > 0 ? active : editions).map(({ settings }) => lookOf(settings)));
  return {
    ...rest,
    schema: STORED_SCHEMA,
    look,
    editions: editions.map(({ settings: { format, model, ...own }, ...edition }) => ({ ...edition, settings: { format, model }, ...(look !== undefined && isSameLook(look, own) ? {} : { look: own }) })),
  };
}

/** The storyboard with a variant that has its own look, or uses the shared one. The own look starts as the shared one. */
export function withOwnLook(stored: StoredStoryboard, editionId: string, hasOwnLook: boolean): StoredStoryboard {
  return { ...stored, editions: stored.editions.map((edition) => (edition.id === editionId ? { ...edition, look: hasOwnLook ? (edition.look ?? stored.look) : undefined } : edition)) };
}

/** The storyboard where an active variant uses the shared look: when none does, that of `editionId` becomes it, and archived ones keep the one before as their own. */
export function withSharedLookOf(stored: StoredStoryboard, editionId: string): StoredStoryboard {
  const look = stored.editions.find(({ id }) => id === editionId)?.look;
  if (look === undefined || stored.editions.some((edition) => isActive(edition) && edition.look === undefined)) return stored;
  return { ...stored, look, editions: stored.editions.map((edition) => ({ ...edition, look: edition.id === editionId ? undefined : (edition.look ?? stored.look) })) };
}

/** The form a file was written in: 1 before variants, 2 before the shared look; null: the form of now. */
export type OldSchema = 1 | 2 | null;

const schemaOf = (value: unknown): unknown => (typeof value === 'object' && value !== null && 'schema' in value ? value.schema : undefined);

/** What a file holds, checked, and the form it was written in. Throws when it is damaged. */
export function readStored(value: unknown): { stored: StoredStoryboard; oldSchema: OldSchema } {
  const schema = schemaOf(value);
  if (schema === STORYBOARD_SCHEMA) return { stored: storedFromDoc(storyboardDocSchema.parse(value)), oldSchema: 1 };
  if (schema === COPIED_LOOKS_SCHEMA) return { stored: storedStoryboardSchema.parse(withSharedLook(value)), oldSchema: 2 };
  return { stored: storedStoryboardSchema.parse(value), oldSchema: null };
}

/** The requests that make and change a variant. */
export const newEditionSchema = z.strictObject({
  name: editionNameSchema,
  /** The variant whose settings and layouts it starts with. */
  from: editionIdSchema,
  shape: z.enum(['16:9', '9:16']),
  /**
   * What its pictures are made from. `empty`: the script alone, nothing of `from` ever reaches the model. `adapt`: the
   * key frames of `from` are the content, laid out anew for this shape by its runs. `copy`: it has the key frames of
   * `from` at once, only in the same shape; the studio does not offer it.
   */
  start: z.enum(['empty', 'adapt', 'copy']),
  /** `own`: a look of its own, at first that of `from`; `shared`: the one the variants share. */
  look: z.enum(['shared', 'own']),
});
export type NewEdition = z.infer<typeof newEditionSchema>;

export const editionChangeSchema = z.union([z.strictObject({ name: editionNameSchema }), z.strictObject({ isArchived: z.boolean() }), z.strictObject({ hasOwnLook: z.boolean() })]);
export type EditionChange = z.infer<typeof editionChangeSchema>;
