import { validateProject, type Project, type TextStep } from '@visual-flow/story-core';
import { z } from 'zod';
import { json } from '@/components/lab/lab-api';
import { STORY_SHAPES } from '@/lib/story-format';
import { PACE_IDS, STYLE_IDS, type GuidePreset, type PacePresetId, type StylePresetId } from '@/lib/guide-presets';
import { EXAMPLE_ID, type StoryboardExample, type StoryboardExampleText } from '@/lib/storyboard-examples';
import { RUN_LINES_TYPE, type RunAnswer } from '@/lib/run-lines';
import { estimateAnswerSchema, scenesEstimateSchema, type EstimateAnswer, type ScenesEstimate } from '@/lib/storyboard-estimate';
import {
  AGENT_MODES,
  storyboardDocSchema,
  storyboardVersionSchema,
  type AgentMode,
  type StoryboardDoc,
  type StoryboardMode,
  type StoryboardSave,
  type StoryboardSummary,
  type StoryboardVersion,
  type VersionNotApplied,
} from '@/lib/storyboard-doc';
import { lookSchema, type EditionChange, type EditionState, type EditionSummary, type NewEdition } from '@/lib/story-editions';
import { textStepSchema } from '@/lib/version-text-edits';
import { RUN_LOST, RUN_NOT_READ, readRun } from './read-run';

/** Browser calls of the Storyboard studio to `/api/storyboards`. */

export type SaveResult =
  | { kind: 'ok'; doc: StoryboardDoc }
  | { kind: 'missing' }
  | { kind: 'refused'; message: string }
  /** Somebody else changed these parts too (keys as in `storyboard-merge.ts`); nothing was saved. */
  | { kind: 'conflict'; parts: string[] }
  /** `isNotWritten`: the server said so. Without it the save may have arrived all the same: no connection, an error of the server, an answer that cannot be read. */
  | { kind: 'failed'; message: string; isNotWritten?: true };

/** The browser's keepalive cap is 64 KiB of body. */
const KEEPALIVE_LIMIT = 60_000;
const SERVER_ERROR = 500;
const NO_CONNECTION = 'No connection to the app. Your changes are kept here.';
export const NO_CONNECTION_READ = 'No connection to the app.';
const NOT_READ_BACK = 'The saved storyboard could not be read back.';
const NOT_READ = 'The storyboard could not be read.';
const ESTIMATE_NOT_READ = 'The estimate could not be read.';

const summarySchema = z.object({ id: z.string(), name: z.string(), updatedAt: z.string(), scenes: z.number(), versions: z.number(), editions: z.array(z.string()) });
const listSchema = z.object({ storyboards: z.array(summarySchema) });
const docAnswerSchema = z.object({ doc: z.unknown() });
const editionSchema = z.object({ id: z.string(), name: z.string(), isArchived: z.boolean(), shape: z.enum(STORY_SHAPES), look: lookSchema, hasOwnLook: z.boolean(), versions: z.number(), keyFramesId: z.string().nullable(), keyFramesShape: z.enum(STORY_SHAPES).nullable() });
const editionsSchema = z.object({ editionId: z.string(), editions: z.array(editionSchema) });
const editionStatesSchema = z.object({ editions: z.array(editionSchema.extend({ outdated: z.number().nullable(), isLookNew: z.boolean().nullable() })) });
const unchangedSchema = z.object({ unchanged: z.literal(true) });
const conflictSchema = z.object({ parts: z.array(z.string()).min(1) });
const lookAnswerSchema = z.object({ doc: storyboardDocSchema, version: storyboardVersionSchema });

export interface PresetWithText<Id extends string> extends GuidePreset<Id> {
  text: string;
}
export interface PresetTexts {
  styles: PresetWithText<StylePresetId>[];
  paces: PresetWithText<PacePresetId>[];
}

const presetSchema = <Id extends string>(ids: readonly [Id, ...Id[]]) =>
  z.object({ id: z.enum(ids), title: z.string(), description: z.string(), text: z.string() });
const presetTextsSchema = z.object({ styles: z.array(presetSchema(STYLE_IDS)), paces: z.array(presetSchema(PACE_IDS)) });

export async function fetchPresetTexts(): Promise<PresetTexts> {
  const answer = presetTextsSchema.safeParse(await json<unknown>(await fetch('/api/storyboard-presets', { cache: 'no-store' })));
  if (!answer.success) throw new Error('The presets could not be read.');
  const lf = (text: string): string => text.replace(/\r\n/g, '\n');
  return { styles: answer.data.styles.map((preset) => ({ ...preset, text: lf(preset.text) })), paces: answer.data.paces.map((preset) => ({ ...preset, text: lf(preset.text) })) };
}

export async function listStoryboards(): Promise<StoryboardSummary[]> {
  const answer = listSchema.safeParse(await json<unknown>(await fetch('/api/storyboards', { cache: 'no-store' })));
  if (!answer.success) throw new Error('The storyboards could not be read.');
  return answer.data.storyboards;
}

function docOf(answer: unknown, message: string): StoryboardDoc {
  const wrapped = docAnswerSchema.safeParse(answer);
  const doc = wrapped.success ? storyboardDocSchema.safeParse(wrapped.data.doc) : null;
  if (!doc?.success) throw new Error(message);
  return doc.data;
}

export async function createStoryboard(name?: string): Promise<StoryboardDoc> {
  const trimmed = name?.trim() ?? '';
  const response = await fetch('/api/storyboards', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(trimmed === '' ? {} : { name: trimmed }),
    cache: 'no-store',
  });
  return docOf(await json<unknown>(response), 'The storyboard could not be created.');
}

/** One variant of a storyboard, and the list of all. */
export interface OpenStoryboard {
  doc: StoryboardDoc;
  editionId: string;
  editions: EditionSummary[];
}

export const pathOf = (id: string): string => `/api/storyboards/${encodeURIComponent(id)}`;
const inEdition = (editionId: string): string => `edition=${encodeURIComponent(editionId)}`;

function openOf(answer: unknown, message: string): OpenStoryboard {
  const doc = docOf(answer, message);
  const parsed = editionsSchema.safeParse(answer);
  if (!parsed.success) throw new Error(message);
  return { doc, ...parsed.data };
}

/** The variant, or without an id the first that is not archived; null when there is none. */
export async function readStoryboard(id: string, editionId: string | null): Promise<OpenStoryboard | null> {
  const response = await getOrThrow(`${pathOf(id)}${editionId === null ? '' : `?${inEdition(editionId)}`}`);
  if (response.status === 404) return null;
  return openOf(await json<unknown>(response), NOT_READ);
}

/** `readStoryboard`, when anything changed since the `updatedAt` of an earlier reading. */
export async function readChanged(id: string, editionId: string, since: string): Promise<OpenStoryboard | 'unchanged' | null> {
  const response = await getOrThrow(`${pathOf(id)}?${inEdition(editionId)}&since=${encodeURIComponent(since)}`);
  if (response.status === 404) return null;
  const answer = await json<unknown>(response);
  return unchangedSchema.safeParse(answer).success ? 'unchanged' : openOf(answer, NOT_READ);
}

async function sendEdition(url: string, method: 'POST' | 'PATCH', body: NewEdition | EditionChange): Promise<OpenStoryboard> {
  let response: Response;
  try {
    response = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
  return openOf(await json<unknown>(response), NOT_READ);
}

/** *New variant*: the answer has the new one open. No model is asked. Throws the route's sentence. */
export const createEdition = (id: string, edition: NewEdition): Promise<OpenStoryboard> => sendEdition(`${pathOf(id)}/editions`, 'POST', edition);

/** Renames a variant, archives it or brings it back, or gives it an own or the shared look. Throws the route's sentence. */
export const changeEdition = (id: string, editionId: string, change: EditionChange): Promise<OpenStoryboard> => sendEdition(`${pathOf(id)}/editions/${encodeURIComponent(editionId)}`, 'PATCH', change);

/** Every variant with how many of its scenes are out of date, and whether its key frames have its look. */
export async function fetchEditionStates(id: string): Promise<EditionState[]> {
  const answer = editionStatesSchema.safeParse(await json<unknown>(await getOrThrow(`${pathOf(id)}/editions`)));
  if (!answer.success) throw new Error('The variants could not be read.');
  return answer.data.editions;
}

async function errorText(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => ({}))) as { error?: unknown };
  return typeof data.error === 'string' ? data.error : fallback;
}

/** POST /api/storyboards/<id>/restore with exactly `{ versionId }`: the server's document with that version current. Throws the route's sentence. */
export async function restoreStoryboardVersion(id: string, versionId: string): Promise<StoryboardDoc> {
  let response: Response;
  try {
    response = await fetch(`/api/storyboards/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ versionId }),
      cache: 'no-store',
    });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
  return docOf(await json<unknown>(response), NOT_READ);
}

/** *Delete all versions*: DELETE /api/storyboards/<id>/versions?edition=<e>&newest=<v>: the server's document without them. `newestId`: the newest version the author sees. Throws the route's sentence. */
export async function deleteVersions(id: string, editionId: string, newestId: string): Promise<StoryboardDoc> {
  let response: Response;
  try {
    response = await fetch(`${pathOf(id)}/versions?${inEdition(editionId)}&newest=${encodeURIComponent(newestId)}`, { method: 'DELETE', cache: 'no-store' });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
  return docOf(await json<unknown>(response), 'The answer could not be read. Reload the page to see whether the versions were deleted.');
}

/** *Apply new look*: POST /api/storyboards/<id>/look with exactly `{ versionId }`: the server's document and the new version. No model is asked. Throws the route's sentence. */
export async function applyLook(id: string, versionId: string): Promise<{ doc: StoryboardDoc; version: StoryboardVersion }> {
  let response: Response;
  try {
    response = await fetch(`/api/storyboards/${encodeURIComponent(id)}/look`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ versionId }),
      cache: 'no-store',
    });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
  const answer = lookAnswerSchema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error('The answer could not be read. Reload the page to see whether the new look was made.');
  return answer.data;
}

/** Never throws. */
export async function saveStoryboard(id: string, editionId: string, edit: StoryboardSave, options: { keepalive?: boolean } = {}): Promise<SaveResult> {
  const body = JSON.stringify(edit);
  let response: Response;
  try {
    response = await fetch(`${pathOf(id)}?${inEdition(editionId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
      cache: 'no-store',
      ...(options.keepalive === true && new TextEncoder().encode(body).length < KEEPALIVE_LIMIT ? { keepalive: true } : {}),
    });
  } catch {
    return { kind: 'failed', message: NO_CONNECTION };
  }
  if (response.status === 404) return { kind: 'missing' };
  if (response.status === 400) return { kind: 'refused', message: await errorText(response, 'The storyboard is not valid.') };
  if (response.status === 409) {
    const conflict = conflictSchema.safeParse(await response.clone().json().catch(() => null));
    if (conflict.success) return { kind: 'conflict', parts: conflict.data.parts };
  }
  if (!response.ok) return { kind: 'failed', message: await errorText(response, 'The storyboard could not be saved.'), ...(response.status < SERVER_ERROR ? { isNotWritten: true } : {}) };
  try {
    return { kind: 'ok', doc: docOf(await response.json(), NOT_READ_BACK) };
  } catch {
    return { kind: 'failed', message: NOT_READ_BACK };
  }
}

const exampleSchema = z.object({ id: z.string().regex(EXAMPLE_ID), title: z.string(), hasScenes: z.boolean() });
const examplesSchema = z.object({ examples: z.array(exampleSchema) });
const exampleTextSchema = z.object({ example: exampleSchema.extend({ text: z.string() }) });

export async function listExamples(): Promise<StoryboardExample[]> {
  const answer = examplesSchema.safeParse(await json<unknown>(await fetch('/api/storyboard-examples', { cache: 'no-store' })));
  if (!answer.success) throw new Error('The examples could not be read.');
  return answer.data.examples;
}

export async function readExample(id: string): Promise<StoryboardExampleText> {
  const answer = exampleTextSchema.safeParse(await json<unknown>(await fetch(`/api/storyboard-examples/${encodeURIComponent(id)}`, { cache: 'no-store' })));
  if (!answer.success) throw new Error('The example could not be read.');
  return answer.data.example;
}

export interface CreateAttempt {
  seconds: number;
  answerChars: number;
  faults: string[];
}

export interface CreateResponse {
  ok: boolean;
  done: boolean;
  mode: AgentMode;
  /** An update, or a run of scenes that keeps others: the version it started from. */
  basedOn?: string;
  /** An update: the notes of the built round that were not carried out, by note id; [] otherwise. */
  notApplied: VersionNotApplied[];
  attempts: CreateAttempt[];
  /** The built round's project as sent; checked with `validateProject` where it is used. */
  project: unknown;
  projectAttempt: number | null;
  model: string;
  costUsd: number | null;
  seconds: number;
  saved: { doc: StoryboardDoc; version: StoryboardVersion } | null;
}

/** A version as a run made it, and the author's text edits, which are not laid over it here. */
export interface VersionAnswer {
  version: StoryboardVersion;
  answer: string | null;
  project: Project | null;
  textSteps: readonly TextStep[];
}

const attemptSchema = z.object({ seconds: z.number(), answerChars: z.number(), faults: z.array(z.string()) });
const notAppliedSchema = z.object({ noteId: z.string(), partly: z.boolean(), reason: z.string() });

export const createResponseSchema: z.ZodType<CreateResponse> = z.object({
  ok: z.boolean(),
  done: z.boolean(),
  mode: z.enum(AGENT_MODES),
  basedOn: z.string().optional(),
  notApplied: z.array(notAppliedSchema).default([]),
  attempts: z.array(attemptSchema),
  project: z.unknown(),
  projectAttempt: z.number().nullable(),
  model: z.string(),
  costUsd: z.number().nullable(),
  seconds: z.number(),
  saved: z.object({ doc: storyboardDocSchema, version: storyboardVersionSchema }).nullable(),
});

const versionAnswerSchema = z.object({ version: storyboardVersionSchema, answer: z.string().nullable(), project: z.unknown(), textSteps: z.array(textStepSchema).default([]) });

export async function getOrThrow(url: string): Promise<Response> {
  try {
    return await fetch(url, { cache: 'no-store' });
  } catch {
    throw new Error(NO_CONNECTION_READ);
  }
}

/** GET /api/storyboards/<id>/estimate?edition=<e>; throws the route's error text, or 'The estimate could not be read.' for a bad answer. */
export async function fetchEstimates(id: string, editionId: string): Promise<EstimateAnswer> {
  const response = await getOrThrow(`${pathOf(id)}/estimate?${inEdition(editionId)}`);
  const answer = estimateAnswerSchema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error(ESTIMATE_NOT_READ);
  return answer.data;
}

/** The scenes to make, in the order of the script, and the version the others are kept from; null: there is none. */
export interface ScenesAsk {
  /** What that version holds; `key-frames` without one. */
  mode: StoryboardMode;
  sceneIds: readonly string[];
  basedOn: string | null;
}

/** GET /api/storyboards/<id>/estimate?scenes=<ids>&base=<v>&edition=<e>; `base` is left out for null. Throws as `fetchEstimates`. */
export async function fetchScenesEstimate(id: string, editionId: string, sceneIds: readonly string[], basedOn: string | null): Promise<ScenesEstimate> {
  const base = basedOn === null ? '' : `&base=${encodeURIComponent(basedOn)}`;
  const response = await getOrThrow(`${pathOf(id)}/estimate?scenes=${sceneIds.map(encodeURIComponent).join(',')}${base}&${inEdition(editionId)}`);
  const answer = scenesEstimateSchema.safeParse(await json<unknown>(response));
  if (!answer.success) throw new Error(ESTIMATE_NOT_READ);
  return answer.data;
}

type OnAnswer = (answer: RunAnswer) => void;

/** The run's result, unchecked: from its lines, or from plain JSON (an error before the run started). Throws the route's sentence. */
function runResult(response: Response, onAnswer: OnAnswer): Promise<unknown> {
  if (response.headers.get('content-type')?.startsWith(RUN_LINES_TYPE) !== true) return json<unknown>(response);
  return response.body === null ? Promise.reject(new Error(RUN_LOST)) : readRun(response.body, onAnswer);
}

async function askAgent(body: Record<string, unknown>, onAnswer: OnAnswer = () => undefined): Promise<CreateResponse> {
  let response: Response;
  try {
    response = await fetch('/api/storyboard-agent', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, stream: true }),
      cache: 'no-store',
    });
  } catch {
    throw new Error('No connection to the app. Nothing was made.');
  }
  const answer = createResponseSchema.safeParse(await runResult(response, onAnswer));
  if (!answer.success) throw new Error(RUN_NOT_READ);
  return answer.data;
}

/** POST /api/storyboard-agent with exactly `{ mode, storyboardId: id, editionId, stream: true }`; `onAnswer` gets each checked answer as it comes. */
export function createVersion(id: string, editionId: string, mode: StoryboardMode, onAnswer?: OnAnswer): Promise<CreateResponse> {
  return askAgent({ mode, storyboardId: id, editionId }, onAnswer);
}

/** Key frames, or animated scenes on a draft, for chosen scenes: POST /api/storyboard-agent with exactly `{ mode, storyboardId: id, editionId, sceneIds, basedOn, stream: true }`; `onAnswer` as in `createVersion`. */
export function createScenes(id: string, editionId: string, { mode, sceneIds, basedOn }: ScenesAsk, onAnswer?: OnAnswer): Promise<CreateResponse> {
  return askAgent({ mode, storyboardId: id, editionId, sceneIds, basedOn }, onAnswer);
}

/** *Update storyboard*: POST /api/storyboard-agent with exactly `{ mode: 'update', storyboardId: id, editionId, basedOn, stream: true }`; `onAnswer` as in `createVersion`. */
export function updateVersion(id: string, editionId: string, basedOn: string, onAnswer?: OnAnswer): Promise<CreateResponse> {
  return askAgent({ mode: 'update', storyboardId: id, editionId, basedOn }, onAnswer);
}

/** GET /api/storyboards/<id>/versions/<v>; the project is checked with `validateProject`. */
export async function readVersion(id: string, versionId: string): Promise<VersionAnswer> {
  const url = `/api/storyboards/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`;
  const parsed = versionAnswerSchema.safeParse(await json<unknown>(await getOrThrow(url)));
  if (!parsed.success) throw new Error('The version could not be read.');
  const { version, answer, project, textSteps } = parsed.data;
  if (project === null || project === undefined) return { version, answer, project: null, textSteps };
  const checked = validateProject(project);
  if (!checked.ok) throw new Error('The version could not be read.');
  return { version, answer, project: checked.project, textSteps };
}
