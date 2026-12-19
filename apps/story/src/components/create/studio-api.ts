import { z } from 'zod';
import { json } from '@/components/lab/lab-api';
import { PACE_IDS, STYLE_IDS, type GuidePreset, type PacePresetId, type StylePresetId } from '@/lib/guide-presets';
import { EXAMPLE_ID, type StoryboardExample, type StoryboardExampleText } from '@/lib/storyboard-examples';
import { storyboardDocSchema, type StoryboardDoc, type StoryboardEdit, type StoryboardSummary } from '@/lib/storyboard-doc';

/** Browser calls of the Storyboard studio to `/api/storyboards`. */

export type SaveResult =
  | { kind: 'ok'; doc: StoryboardDoc }
  | { kind: 'missing' }
  | { kind: 'refused'; message: string }
  | { kind: 'failed'; message: string };

/** The browser's keepalive cap is 64 KiB of body. */
const KEEPALIVE_LIMIT = 60_000;
const NO_CONNECTION = 'No connection to the app. Your changes are kept here.';
const NOT_READ_BACK = 'The saved storyboard could not be read back.';
const NOT_READ = 'The storyboard could not be read.';

const summarySchema = z.object({ id: z.string(), name: z.string(), updatedAt: z.string(), scenes: z.number(), versions: z.number() });
const listSchema = z.object({ storyboards: z.array(summarySchema) });
const docAnswerSchema = z.object({ doc: z.unknown() });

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

/** Null when there is none. */
export async function readStoryboard(id: string): Promise<StoryboardDoc | null> {
  const response = await fetch(`/api/storyboards/${encodeURIComponent(id)}`, { cache: 'no-store' });
  if (response.status === 404) return null;
  return docOf(await json<unknown>(response), NOT_READ);
}

async function errorText(response: Response, fallback: string): Promise<string> {
  const data = (await response.json().catch(() => ({}))) as { error?: unknown };
  return typeof data.error === 'string' ? data.error : fallback;
}

/** Never throws. */
export async function saveStoryboard(id: string, edit: StoryboardEdit, options: { keepalive?: boolean } = {}): Promise<SaveResult> {
  const body = JSON.stringify(edit);
  let response: Response;
  try {
    response = await fetch(`/api/storyboards/${encodeURIComponent(id)}`, {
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
  if (!response.ok) return { kind: 'failed', message: await errorText(response, 'The storyboard could not be saved.') };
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
