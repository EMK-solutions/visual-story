import { stagingSchema, type KeyFramesSheet, type KeyVisualUse } from '@visual-flow/story-core';
import { z } from 'zod';
import { DEFAULT_STORY_FORMAT, fitsShape, storyFormatSchema } from '@/lib/story-format';
import { NOTE_TEXT_LIMIT, VERSION_ID, type StoryboardApproval, type StoryboardNote } from '@/lib/storyboard-doc';
import { EXAMPLE_ID } from '@/lib/storyboard-examples';
import { noteId, withApproval, withNote } from '@/lib/storyboard-notes';

/**
 * The plan of a Storyboard studio test round (SB P6): its brief, the script of each story, the targets of the one
 * update with notes, and the spending guard over the round's ledger. Pure: no file or network access (the runner
 * `scripts/storyboard-round.ts` reads and writes). Plan: docs/product-modules/story/plans/storyboard-studio/P6-test-round.md.
 */

export const ROUND_STEPS = ['key-frames', 'animated', 'update', 'judge-key-frames', 'judge-animated'] as const;
export type RoundStep = (typeof ROUND_STEPS)[number];

/** The most one call of the step is expected to cost (USD), counted before the call. */
export const STEP_RESERVE_USD: Readonly<Record<RoundStep, number>> = {
  'key-frames': 0.6,
  animated: 0.6,
  update: 0.35,
  'judge-key-frames': 0.12,
  'judge-animated': 0.12,
};

/**
 * `reserved`: written before a call starts and replaced by its outcome; it stays when the run was killed meanwhile.
 * `earlier`: what earlier rounds under the same cap spent, given by hand (`earlierEntry`); no call of this round.
 */
export const LEDGER_OUTCOMES = ['kept', 'not-kept', 'error', 'skipped-budget', 'skipped-missing', 'reserved', 'earlier'] as const;
export type LedgerOutcome = (typeof LEDGER_OUTCOMES)[number];

const MAX_CAP_USD = 10;
const MAX_STORIES = 12;
const MAX_SCENES = 12;
const MODEL_ID_LIMIT = 120;
const SCENE_TITLE_LIMIT = 200;
const ROUND_NAME_LIMIT = 60;
const SEGMENT_START_LIMITS = { min: 3, max: 200 } as const;
const CENTS = 100;
const SPENT_PRECISION = 1e6;

const modelChoiceSchema = z.strictObject({
  provider: z.enum(['openai', 'anthropic']),
  model: z.string().min(1).max(MODEL_ID_LIMIT),
});

const sceneSplitSchema = z.strictObject({
  title: z.string().trim().min(1).max(SCENE_TITLE_LIMIT),
  from: z.number().int().min(1),
  /** Where the speaker is seen in this scene; left out: as in the story. Without a share: the room is the story's (`stagingOfScene`). */
  staging: stagingSchema.optional(),
});

/** The step whose version another step needs. */
const STEP_NEEDS: Readonly<Partial<Record<RoundStep, RoundStep>>> = { update: 'key-frames', 'judge-key-frames': 'key-frames', 'judge-animated': 'animated' };

const DEFAULT_ROUND_NAME = 'SB round 1';

const roundStorySchema = z
  .strictObject({
    /** Names the story in the round: its folder, state and ledger entries. Left out: the `id`. */
    key: z.string().regex(EXAMPLE_ID).optional(),
    /** The business story whose words it has. */
    id: z.string().regex(EXAMPLE_ID),
    format: storyFormatSchema.default(DEFAULT_STORY_FORMAT),
    steps: z.array(z.enum(ROUND_STEPS)).min(1).default([...ROUND_STEPS]),
    scenes: z.array(sceneSplitSchema).min(1).max(MAX_SCENES).nullable(),
    frameNote: z
      .strictObject({
        segmentStartsWith: z.string().min(SEGMENT_START_LIMITS.min).max(SEGMENT_START_LIMITS.max),
        text: z.string().min(1).max(NOTE_TEXT_LIMIT),
      })
      .optional(),
    keyVisualNote: z.string().min(1).max(NOTE_TEXT_LIMIT).optional(),
  })
  .superRefine(({ steps, frameNote, keyVisualNote, format, scenes }, ctx) => {
    for (const step of steps) {
      const needed = STEP_NEEDS[step];
      if (needed !== undefined && !steps.includes(needed)) ctx.addIssue({ code: 'custom', path: ['steps'], message: `The step "${step}" needs the step "${needed}".` });
    }
    if (steps.includes('update') && (frameNote === undefined || keyVisualNote === undefined)) {
      ctx.addIssue({ code: 'custom', path: ['steps'], message: 'The step "update" needs a frame note and a key-visual note.' });
    }
    scenes?.forEach(({ staging }, index) => {
      if (staging !== undefined && 'share' in staging && staging.share !== undefined) {
        ctx.addIssue({ code: 'custom', path: ['scenes', index, 'staging', 'share'], message: 'A scene takes the room of the story: write the "share" in its "format".' });
      }
      if (staging === undefined || fitsShape(staging, format.shape)) return;
      ctx.addIssue({ code: 'custom', path: ['scenes', index, 'staging'], message: `The layout "${staging.kind}" does not fit a story in ${format.shape}` });
    });
  })
  .transform((story) => ({ ...story, key: story.key ?? story.id, steps: ROUND_STEPS.filter((step) => story.steps.includes(step)) }));

export const roundBriefSchema = z
  .strictObject({
    about: z.string(),
    /** The start of the storyboards' names. */
    name: z.string().trim().min(1).max(ROUND_NAME_LIMIT).default(DEFAULT_ROUND_NAME),
    cap: z.number().gt(0).max(MAX_CAP_USD),
    model: modelChoiceSchema,
    judge: modelChoiceSchema,
    stories: z.array(roundStorySchema).min(1).max(MAX_STORIES),
  })
  .refine((brief) => new Set(brief.stories.map((story) => story.key)).size === brief.stories.length, {
    message: 'Each story may be named only once.',
    path: ['stories'],
  });

export type RoundBrief = z.output<typeof roundBriefSchema>;
export type RoundStory = RoundBrief['stories'][number];
/** The two notes of the step `update`; the brief makes sure a story with that step has them. */
export type UpdateNotes = Required<Pick<RoundStory, 'frameNote' | 'keyVisualNote'>>;
export type SceneSplit = z.output<typeof sceneSplitSchema>;

/** The paragraphs of `text`: CRLF read as LF, blocks apart by one or more blank lines, each trimmed, empty ones dropped. */
function paragraphsOf(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n[ \t]*\n\s*/)
    .map((block) => block.trim())
    .filter((block) => block !== '');
}

/** Throws when the scenes do not start at 1, do not rise, or start past the last paragraph. */
function checkSplits(scenes: readonly SceneSplit[], paragraphs: number): void {
  scenes.forEach((scene, index) => {
    const before = scenes[index - 1];
    if (before === undefined && scene.from !== 1) throw new Error('The first scene must start at paragraph 1.');
    if (before !== undefined && scene.from <= before.from) throw new Error(`Scene "${scene.title}" must start after the scene before.`);
    if (scene.from > paragraphs) throw new Error(`Scene "${scene.title}" starts at paragraph ${scene.from}, but the words have ${paragraphs}.`);
  });
}

/**
 * The script text of a story. `scenes` null: `text` as it is. Else the paragraphs of `text` (CRLF read as LF; blocks
 * apart by one or more blank lines, each trimmed, empty ones dropped) as `# <title>\n<paragraphs joined by '\n\n'>`
 * per scene, scenes joined by '\n\n', '\n' at the end; scene i takes the paragraphs from its `from` to the next
 * scene's `from` - 1. Throws Error with: `The first scene must start at paragraph 1.`,
 * `Scene "<title>" must start after the scene before.`, `Scene "<title>" starts at paragraph <n>, but the words have <m>.`
 */
export function roundScript(text: string, scenes: readonly SceneSplit[] | null): string {
  if (scenes === null) return text;
  if (scenes.length === 0) throw new Error('The first scene must start at paragraph 1.');
  const paragraphs = paragraphsOf(text);
  checkSplits(scenes, paragraphs.length);
  const blocks = scenes.map((scene, index) => {
    const end = scenes[index + 1]?.from ?? paragraphs.length + 1;
    return `# ${scene.title}\n${paragraphs.slice(scene.from - 1, end - 1).join('\n\n')}`;
  });
  return `${blocks.join('\n\n')}\n`;
}

/** 1-based index of the one segment that starts with `start` (after trim); 0 when none or more than one does. */
export function segmentIndex(segments: readonly string[], start: string): number {
  const wanted = start.trim();
  const found = segments.flatMap((segment, index) => (segment.trim().startsWith(wanted) ? [index + 1] : []));
  return found.length === 1 ? (found[0] ?? 0) : 0;
}

export interface LedgerEntry {
  story: string;
  step: RoundStep;
  at: string;
  outcome: LedgerOutcome;
  costUsd: number | null;
  seconds: number;
  file?: string;
  detail?: string;
}

export interface UpdateTargets {
  basedOn: string;
  frameId: string;
  approvedFrameId: string | null;
  keyVisualId: string | null;
  keyVisualCase: 'applicable' | 'blocked' | 'none';
}

export interface RoundStoryState {
  storyboardId: string;
  segments: string[];
  scenes: number;
  /** 1-based: the segment of the frame note; 0 without one. */
  frameNoteSegment: number;
  /** The estimate route's answer at the dry run (kept as given). */
  estimate: unknown;
  /** Version ids by step, once kept. */
  versions: { 'key-frames'?: string; animated?: string; update?: string };
  targets?: UpdateTargets;
}

export interface RoundState {
  schema: 1;
  stamp: string;
  briefFile: string;
  cap: number;
  host: string;
  createdAt: string;
  stories: Record<string, RoundStoryState>;
  ledger: LedgerEntry[];
}

const ledgerEntrySchema = z.strictObject({
  story: z.string().min(1),
  step: z.enum(ROUND_STEPS),
  at: z.string().min(1),
  outcome: z.enum(LEDGER_OUTCOMES),
  costUsd: z.number().min(0).nullable(),
  seconds: z.number().min(0),
  file: z.string().min(1).optional(),
  detail: z.string().optional(),
});

const updateTargetsSchema = z.strictObject({
  basedOn: z.string().regex(VERSION_ID),
  frameId: z.string().min(1),
  approvedFrameId: z.string().min(1).nullable(),
  keyVisualId: z.string().min(1).nullable(),
  keyVisualCase: z.enum(['applicable', 'blocked', 'none']),
});

const versionId = z.string().regex(VERSION_ID);

const roundStoryStateSchema = z.strictObject({
  storyboardId: z.string().min(1),
  segments: z.array(z.string()),
  scenes: z.number().int().min(0),
  frameNoteSegment: z.number().int().min(0),
  estimate: z.unknown(),
  versions: z.strictObject({ 'key-frames': versionId.optional(), animated: versionId.optional(), update: versionId.optional() }),
  targets: updateTargetsSchema.optional(),
});

export const roundStateSchema: z.ZodType<RoundState> = z.strictObject({
  schema: z.literal(1),
  stamp: z.string().min(1),
  briefFile: z.string().min(1),
  cap: z.number().gt(0).max(MAX_CAP_USD),
  host: z.string().min(1),
  createdAt: z.string().min(1),
  stories: z.record(z.string(), roundStoryStateSchema),
  ledger: z.array(ledgerEntrySchema),
});

/** What one entry counts: a null cost of a call that ran or was started (error, kept, not-kept, reserved) counts the step's reserve; an error never less than it. */
function countedOf(entry: LedgerEntry): number {
  if (entry.outcome === 'skipped-budget' || entry.outcome === 'skipped-missing') return 0;
  const reserve = STEP_RESERVE_USD[entry.step];
  if (entry.costUsd === null) return reserve;
  return entry.outcome === 'error' ? Math.max(entry.costUsd, reserve) : entry.costUsd;
}

/** Dollars counted: `costUsd` of each entry; an `error` or `reserved` entry, or a `kept`/`not-kept` one without a cost, counts its step's reserve; skipped entries 0. */
export function spentOf(ledger: readonly LedgerEntry[]): number {
  const sum = ledger.reduce((total, entry) => total + countedOf(entry), 0);
  return Math.round(sum * SPENT_PRECISION) / SPENT_PRECISION;
}

const EARLIER_ROUNDS = 'earlier-rounds';

/** The first entry of a round whose cap also holds for rounds before it. Its step says nothing: an entry must have one. */
export const earlierEntry = (costUsd: number, at: string): LedgerEntry => ({ story: EARLIER_ROUNDS, step: 'key-frames', at, outcome: 'earlier', costUsd, seconds: 0, detail: 'Spent in earlier rounds.' });

/** The ledger with a call that starts now: it counts its reserve until `settled` replaces it. */
export const withReserved = (ledger: readonly LedgerEntry[], story: string, step: RoundStep, at: string): LedgerEntry[] => [
  ...ledger,
  { story, step, at, outcome: 'reserved', costUsd: null, seconds: 0, detail: 'The call has started.' },
];

/** The ledger with the outcome of a step: in place of the call's reserved entry, the last one; a step without a call is added. */
export function settled(ledger: readonly LedgerEntry[], entry: LedgerEntry): LedgerEntry[] {
  const last = ledger.at(-1);
  const hadCall = entry.outcome !== 'skipped-budget' && entry.outcome !== 'skipped-missing';
  const isItsCall = hadCall && last?.outcome === 'reserved' && last.story === entry.story && last.step === entry.step;
  return [...(isItsCall ? ledger.slice(0, -1) : ledger), entry];
}

const cents = (dollars: number): number => Math.round(dollars * CENTS);

/** `spentOf(ledger) + STEP_RESERVE_USD[step] <= cap` (to the cent: compare in whole cents, `Math.round(x * 100)`). */
export function mayRun(ledger: readonly LedgerEntry[], step: RoundStep, cap: number): boolean {
  return cents(spentOf(ledger)) + cents(STEP_RESERVE_USD[step]) <= cents(cap);
}

const DONE_OUTCOMES: ReadonlySet<LedgerOutcome> = new Set<LedgerOutcome>(['kept', 'not-kept', 'skipped-missing']);

/** A `kept`, `not-kept` or `skipped-missing` entry exists for the story and step. */
export function isDone(ledger: readonly LedgerEntry[], story: string, step: RoundStep): boolean {
  return ledger.some((entry) => entry.story === story && entry.step === step && DONE_OUTCOMES.has(entry.outcome));
}

/** The key visual in the most frames; ties go to the first in sheet order. */
function mostSeen(visuals: readonly KeyVisualUse[]): KeyVisualUse | undefined {
  return visuals.reduce<KeyVisualUse | undefined>((best, visual) => (best === undefined || visual.frames.length > best.frames.length ? visual : best), undefined);
}

/** Design § The round, rules 1 to 3; `{ problem: 'No key frame covers segment s<n>.' }` when no row has `s<n>`. */
export function chooseUpdateTargets(sheet: KeyFramesSheet, basedOn: string, frameNoteSegment: number): UpdateTargets | { problem: string } {
  const segment = `s${frameNoteSegment}`;
  const noted = sheet.rows.find((row) => row.segmentIds.includes(segment));
  if (noted === undefined) return { problem: `No key frame covers segment ${segment}.` };
  const approvedFrameId = sheet.rows.find((row) => row.snapshotId !== noted.snapshotId)?.snapshotId ?? null;
  const base = { basedOn, frameId: noted.snapshotId, approvedFrameId };
  if (sheet.keyVisuals.length === 0) return { ...base, keyVisualId: null, keyVisualCase: 'none' };
  const open = sheet.keyVisuals.filter((visual) => approvedFrameId === null || !visual.frames.includes(approvedFrameId));
  const applicable = mostSeen(open);
  if (applicable !== undefined) return { ...base, keyVisualId: applicable.id, keyVisualCase: 'applicable' };
  return { ...base, keyVisualId: mostSeen(sheet.keyVisuals)?.id ?? null, keyVisualCase: 'blocked' };
}

/** The notes and approvals with the round's note on the frame, on the key visual (when one) and the approval (when one), on `targets.basedOn`; through `withNote` / `withApproval`; never changes the input. */
export function roundNotes(
  doc: { notes: readonly StoryboardNote[]; approvals: readonly StoryboardApproval[] },
  targets: UpdateTargets,
  story: UpdateNotes,
  now: Date,
): { notes: StoryboardNote[]; approvals: StoryboardApproval[] } {
  const { basedOn } = targets;
  const framed = withNote(doc.notes, basedOn, { scope: 'frame', target: targets.frameId }, story.frameNote.text, now);
  const notes = targets.keyVisualId === null ? framed : withNote(framed, basedOn, { scope: 'key-visual', target: targets.keyVisualId }, story.keyVisualNote, now);
  const approvals =
    targets.approvedFrameId === null ? (doc.approvals as StoryboardApproval[]) : withApproval(doc.approvals, basedOn, targets.approvedFrameId, true, now);
  return { notes, approvals };
}

/** The doc note ids of the round's two notes: `noteId(basedOn, { scope: 'frame', target: frameId })` and, with a key visual, `{ scope: 'key-visual', target }`. */
export function roundNoteIds(targets: UpdateTargets): { frame: string; keyVisual: string | null } {
  return {
    frame: noteId(targets.basedOn, { scope: 'frame', target: targets.frameId }),
    keyVisual: targets.keyVisualId === null ? null : noteId(targets.basedOn, { scope: 'key-visual', target: targets.keyVisualId }),
  };
}
