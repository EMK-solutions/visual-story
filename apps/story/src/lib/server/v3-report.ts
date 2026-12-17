import { AREA_TEMPLATE_NAMES } from '@visual-flow/story-core';
import { JUDGE_CRITERIA } from '@/lib/judge-types';
import { v3ModelName } from './v3-run';

/**
 * The tables of the v3 drafts report (FA P6.2d): what each draft and its hand version use, and how the
 * runs and the judge went. `scripts/v3-report.ts` reads the files and prints `v3ReportMarkdown`.
 */

export { JUDGE_CRITERIA };

export interface V3Features {
  pictures: number;
  withoutAreas: number;
  /** Template names, or "grid" for a written grid, in order of first use, each once. */
  templates: string[];
  splits: number;
  /** Per contents kind: an arrangement name, "diagram:<name>", "free", "ids" (no arrange). */
  contents: Record<string, number>;
  /** Pictures or transitions that use each: reveal, dim, pin, texts, camera, via, stagger, timing, walkthrough, lit. */
  presets: Record<string, number>;
}

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const records = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const isFilled = (value: unknown): boolean => (Array.isArray(value) ? value.length > 0 : isRecord(value) ? Object.keys(value).length > 0 : value !== undefined && value !== null && value !== false);

const PICTURE_PRESETS = ['reveal', 'dim', 'pin', 'texts', 'camera', 'walkthrough', 'lit'] as const;
const MOVE_PRESETS = ['via', 'stagger', 'timing'] as const;
const PRESETS = ['reveal', 'dim', 'pin', 'texts', 'camera', 'via', 'stagger', 'timing', 'walkthrough', 'lit'] as const;

const templateName = (template: unknown): string | undefined => {
  if (typeof template === 'string' && (AREA_TEMPLATE_NAMES as readonly string[]).includes(template)) return template;
  return template === undefined ? undefined : 'grid';
};

/** The kind of one `contents` entry. */
function contentsKind(entry: Json): string {
  if (typeof entry.diagram === 'string') return `diagram:${entry.diagram}`;
  if ('free' in entry) return 'free';
  return typeof entry.arrange === 'string' ? entry.arrange : 'ids';
}

const add = (counts: Record<string, number>, key: string): void => {
  counts[key] = (counts[key] ?? 0) + 1;
};

/** What an answer uses: pictures, areas, contents and presets. Key pictures only; anything else counts as nothing. */
export function v3Features(answer: unknown): V3Features {
  const snapshots = records(isRecord(answer) ? answer.snapshots : undefined).filter((snapshot) => snapshot.kind !== 'interim');
  const transitions = records(isRecord(answer) ? answer.transitions : undefined);
  const features: V3Features = { pictures: snapshots.length, withoutAreas: 0, templates: [], splits: 0, contents: {}, presets: Object.fromEntries(PRESETS.map((name) => [name, 0])) };
  for (const snapshot of snapshots) {
    const areas = isRecord(snapshot.areas) ? snapshot.areas : undefined;
    if (areas === undefined) features.withoutAreas += 1;
    const template = templateName(areas?.template);
    if (template !== undefined && !features.templates.includes(template)) features.templates.push(template);
    features.splits += isRecord(areas?.split) ? Object.keys(areas.split).length : 0;
    for (const entry of Object.values(isRecord(snapshot.contents) ? snapshot.contents : {}).filter(isRecord)) add(features.contents, contentsKind(entry));
    for (const name of PICTURE_PRESETS) if (isFilled(snapshot[name])) add(features.presets, name);
  }
  for (const transition of transitions) for (const name of MOVE_PRESETS) if (isFilled(transition[name])) add(features.presets, name);
  return features;
}

/** The verdict and six scores of a `judge.json` (or of the judge's answer in it), or null. */
export function judgeScores(judge: unknown): { verdict: string; scores: Record<string, number> } | null {
  const answer = isRecord(judge) && isRecord(judge.answer) ? judge.answer : judge;
  if (!isRecord(answer) || typeof answer.verdict !== 'string') return null;
  const written = isRecord(answer.scores) ? answer.scores : {};
  const scores: Record<string, number> = {};
  for (const criterion of JUDGE_CRITERIA) {
    const entry = written[criterion];
    if (isRecord(entry) && typeof entry.score === 'number') scores[criterion] = entry.score;
  }
  return { verdict: answer.verdict, scores };
}

export interface V3ReportRow {
  story: string;
  model: string;
  isAgent: boolean;
  /** Faults per attempt. */
  attempts: number[];
  faultsLeft: number;
  costUsd: number | null;
  draft: ReturnType<typeof judgeScores>;
  hand: ReturnType<typeof judgeScores>;
  features: V3Features;
  handFeatures: V3Features;
}

const NONE = '—';
const cell = (value: string | number | null | undefined): string => (value === null || value === undefined || value === '' ? NONE : String(value));
const counts = (record: Record<string, number>): string => {
  const used = Object.entries(record).filter(([, count]) => count > 0);
  return used.length === 0 ? NONE : used.map(([name, count]) => `${name} ${count}`).join(', ');
};
const pair = (draft: string, hand: string): string => `${draft} / ${hand}`;
const modelLabel = (row: V3ReportRow): string => `${v3ModelName(row.model).label}${row.isAgent ? ' (agent)' : ''}`;

function resultRow(row: V3ReportRow): string {
  const scores = JUDGE_CRITERIA.map((criterion) => pair(cell(row.draft?.scores[criterion]), cell(row.hand?.scores[criterion])));
  const cost = row.costUsd === null ? NONE : row.costUsd.toFixed(3);
  return `| ${row.story} | ${modelLabel(row)} | ${row.attempts.join(', ')} | ${row.faultsLeft} | ${cost} | ${pair(cell(row.draft?.verdict), cell(row.hand?.verdict))} | ${scores.join(' | ')} |`;
}

function featureRow(row: V3ReportRow): string {
  const { features: draft, handFeatures: hand } = row;
  const templates = (features: V3Features) => (features.templates.length === 0 ? NONE : features.templates.join(', '));
  return `| ${row.story} | ${modelLabel(row)} | ${pair(String(draft.pictures), String(hand.pictures))} | ${pair(String(draft.withoutAreas), String(hand.withoutAreas))} | ${pair(templates(draft), templates(hand))} | ${pair(String(draft.splits), String(hand.splits))} | ${pair(counts(draft.contents), counts(hand.contents))} | ${pair(counts(draft.presets), counts(hand.presets))} |`;
}

/** Two markdown tables: results (story, model, faults per attempt, faults left, cost, judge verdict and scores of draft against hand) and features (what each draft and its hand version use). */
export function v3ReportMarkdown(rows: readonly V3ReportRow[]): string {
  const criteria = JUDGE_CRITERIA.map((criterion) => ` ${criterion} |`).join('');
  return [
    '### Results (draft / hand)',
    '',
    `| Story | Model | Faults per attempt | Faults left | Cost (USD) | Verdict |${criteria}`,
    `|---|---|---|---|---|---|${JUDGE_CRITERIA.map(() => '---|').join('')}`,
    ...rows.map(resultRow),
    '',
    '### Features (draft / hand)',
    '',
    '| Story | Model | Pictures | Without areas | Templates | Splits | Contents | Presets |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map(featureRow),
    '',
  ].join('\n');
}
