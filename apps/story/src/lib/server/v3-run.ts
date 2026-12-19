import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { freeSegments, scenePlan, splitSegments, type SceneNote } from '@visual-flow/story-core';
import { FRAME_AREA_STORIES, type FrameAreaId } from '@/components/frame-area-demos';
import { frameAreaWordsPath } from './frame-areas';

/**
 * The tested parts of the v3 runner (`scripts/v3-run.ts`, FA P6.2c): the words of a draft, the names of its
 * gallery version and files, and the agent path's prompt and answer files.
 */

export interface V3Words {
  segments: string[];
  scenes: SceneNote[];
  style?: string;
  /** The story's gallery pattern folder, relative to the app (`gallery/use-cases/…`); none for a story with words of its own. */
  galleryDir?: string;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

const splitTexts = (spoken: string): string[] => splitSegments(spoken).map(({ text }) => text);

/** H5, H6: the words of the hand version, its author's scenes and style, and its gallery pattern folder. */
export async function v3Words(id: FrameAreaId, root = process.cwd()): Promise<V3Words> {
  const segments = freeSegments(await readFile(frameAreaWordsPath(id, root), 'utf8')).map(({ text }) => text);
  const { gallery } = FRAME_AREA_STORIES[id];
  if (gallery === undefined) return { segments, scenes: [] };
  const galleryDir = path.join('gallery', gallery);
  const pattern: unknown = JSON.parse(await readFile(path.join(root, galleryDir, 'pattern.json'), 'utf8'));
  const style = isRecord(pattern) && typeof pattern.style === 'string' ? pattern.style : undefined;
  const scened = await readFile(path.join(root, galleryDir, 'words.scenes.md'), 'utf8').catch(() => null);
  const scenes = scened === null ? [] : scenesOf(scened, segments, galleryDir);
  return { segments, scenes, ...(style === undefined ? {} : { style }), galleryDir };
}

/** The author's scenes of a scenes file, which must say what the words say. */
function scenesOf(scened: string, segments: readonly string[], galleryDir: string): SceneNote[] {
  const plan = scenePlan(scened, splitTexts);
  if (plan.problems.length > 0) throw new Error(plan.problems.join('\n'));
  if (plan.segments.join('\n') !== segments.join('\n')) throw new Error(`${galleryDir}/words.scenes.md does not say what the words say`);
  return plan.scenes;
}

const MODEL_NAMES: Readonly<Record<string, { key: string; label: string }>> = {
  'gpt-6.2-sol': { key: 'sol', label: 'GPT-6.2 Sol' },
  'claude-opus-5-5': { key: 'opus', label: 'Opus 5.5' },
};

/** Letters and digits, words joined by `-`: safe in a version id and a file name. */
const keyOf = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** As the runners' `slugOf`: dots kept (`gpt-6.2-sol`). */
const fileSlug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '');

/** `gpt-6.2-sol` → `{ key: 'sol', label: 'GPT-6.2 Sol' }`, `claude-opus-5-5` → `{ key: 'opus', label: 'Opus 5.5' }`; another id → its slug as both. */
export function v3ModelName(model: string): { key: string; label: string } {
  const known = MODEL_NAMES[model];
  if (known !== undefined) return known;
  const slug = keyOf(model);
  return { key: slug, label: slug };
}

export interface V3Version {
  id: string;
  label: string;
  style: 'guided';
  file: string;
  source: string;
  faults?: number;
}

const VERSION_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9];

/** H10: the gallery version of a draft, or null when every id up to `-9` is taken. */
export function v3Version(input: { taken: ReadonlySet<string>; model: string; isAgent: boolean; faults: number; runFile: string }): V3Version | null {
  const { key, label } = v3ModelName(input.model);
  const base = `v3-${key}`;
  const id = [base, ...VERSION_NUMBERS.map((number) => `${base}-${number}`)].find((each) => !input.taken.has(each));
  if (id === undefined) return null;
  const agent = input.isAgent ? ' (agent)' : '';
  const faults = input.faults > 0 ? input.faults : undefined;
  return {
    id,
    label: `v3, ${label}${agent}${faults === undefined ? '' : `, ${faults} ${faults === 1 ? 'fault' : 'faults'}`}`,
    style: 'guided',
    file: `${id}-${fileSlug(input.model)}.project.json`,
    source: `${input.model}${agent}, /api/v3-agent, test-runs/v3/${path.basename(input.runFile)}`,
    ...(faults === undefined ? {} : { faults }),
  };
}

/** The modes of the runner besides the v3 story (SB P3.6): `key-frames`, a storyboard through `/api/storyboard-agent`. */
export const V3_RUN_MODES = ['key-frames'] as const;
export type V3RunMode = (typeof V3_RUN_MODES)[number];

/** The run file's name: `<id>-<pace>-<model>[-agent][-<mode>]-<time>.json` (without a mode, the v3 run's name as before). */
export function v3RunFileName(run: { id: string; pace: string; model: string; isAgent: boolean; mode?: V3RunMode; time: string }): string {
  return `${run.id}-${run.pace}-${fileSlug(run.model)}${run.isAgent ? '-agent' : ''}${run.mode === undefined ? '' : `-${run.mode}`}-${run.time}.json`;
}

/** Was the stored prompt (`prompt.json`) written for this mode? Both absent is the v3 story. */
export function samePromptMode(meta: { mode?: unknown }, mode: string | undefined): boolean {
  return (meta.mode ?? undefined) === mode;
}

const ANSWER_FILE = /^answer-([1-9]\d*)\.txt$/;

/** The answer files of the agent path in round order; a gap (answer-3 without answer-2) or a file of another name is an error. */
export function agentAnswerFiles(names: readonly string[]): string[] {
  const odd = names.filter((name) => name.startsWith('answer') && !ANSWER_FILE.test(name));
  if (odd.length > 0) throw new Error(`Answer files are named answer-1.txt, answer-2.txt, …: ${odd.join(', ')} is not`);
  const numbers = names.flatMap((name) => {
    const match = ANSWER_FILE.exec(name);
    return match ? [Number(match[1])] : [];
  });
  const sorted = [...numbers].sort((a, b) => a - b);
  const gap = sorted.findIndex((number, index) => number !== index + 1);
  if (gap >= 0) throw new Error(`answer-${gap + 1}.txt is missing`);
  return sorted.map((number) => `answer-${number}.txt`);
}

/** H12: the exact text the lead gives the Opus subagent. */
export function agentPrompt(system: string, user: string): string {
  return [
    'You answer as a model called through an API, for a test of a writing guide. Do not use any tool: read no file, run no command, search nothing. Everything you need is in this message.',
    '',
    'The text between the lines "=== SYSTEM ===" and "=== USER ===" is your system prompt. The text after "=== USER ===" is the user\'s message. Answer the user\'s message as the system prompt says.',
    '',
    'Your final message is your answer and nothing else.',
    '',
    '=== SYSTEM ===',
    system,
    '',
    '=== USER ===',
    user,
  ].join('\n');
}

/** H11: `<id>.<key>.answer.json`. */
export const draftAnswerName = (id: FrameAreaId, key: string): string => `${id}.${key}.answer.json`;

/** N10: what `prompt.json` keeps of the words. */
export interface StoredWords {
  segments?: unknown;
  scenes?: unknown;
  style?: unknown;
}

/** N10: do the words stored with a prompt still say what the story's words say now (segments, the author's scenes, style)? */
export function sameWords(stored: StoredWords, current: V3Words): boolean {
  const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
  return same(stored.segments, current.segments) && same(stored.scenes ?? [], current.scenes) && same(stored.style ?? null, current.style ?? null);
}

/** B1: the round that built the project of a run, with its faults and answer; null when no round built one. */
export function builtRound(data: {
  project?: unknown;
  projectAttempt?: number | null;
  projectAnswer?: string;
  attempts?: ReadonlyArray<{ faults: readonly string[] }>;
}): { round: number; faults: number; answer: string } | null {
  const round = data.projectAttempt;
  if (data.project == null || typeof round !== 'number' || typeof data.projectAnswer !== 'string') return null;
  const attempt = data.attempts?.[round - 1];
  return attempt === undefined ? null : { round, faults: attempt.faults.length, answer: data.projectAnswer };
}
