import { MAX_STEP_WORDS, MAX_TEXT_STEPS, TEXT_SIZE_RANGE, TEXT_TONES, WORD_FIELDS, type TextStep } from '@visual-flow/story-core';
import { z } from 'zod';

/**
 * What the author changed by hand on the texts of a version (TE, ADR-024): a list of steps kept in the document beside
 * the notes, and laid over the version when it is read. The version itself never changes. Client-safe.
 */

export interface VersionTextEdits {
  versionId: string;
  /** In the order they were made. */
  steps: TextStep[];
}

const NO_STEPS: readonly TextStep[] = [];
/** Longer than new words may be: a text of the model that is replaced can be longer. */
const OLD_WORDS_LIMIT = 4000;
const ID_LIMIT = 300;
const MAX_VERSION_LISTS = 200;

/** The steps of one version, the same empty list for none. */
export const textStepsOf = (edits: readonly VersionTextEdits[] | undefined, versionId: string): readonly TextStep[] => edits?.find((one) => one.versionId === versionId)?.steps ?? NO_STEPS;

/** The list with other steps for one version. A version without steps is not in it. */
export function withTextStepsOf(edits: readonly VersionTextEdits[] | undefined, versionId: string, steps: readonly TextStep[]): VersionTextEdits[] {
  const others = (edits ?? []).filter((one) => one.versionId !== versionId);
  return steps.length === 0 ? others : [...others, { versionId, steps: [...steps] }];
}

/** The page's list plus the server's steps of `versionId` when it has none; the same list when there is nothing to add. */
export function withTextEditsOf(local: readonly VersionTextEdits[], server: readonly VersionTextEdits[] | undefined, versionId: string): VersionTextEdits[] {
  const missing = local.some((one) => one.versionId === versionId) ? undefined : server?.find((one) => one.versionId === versionId);
  return missing === undefined ? (local as VersionTextEdits[]) : [...local, missing];
}

const finite = z.number().finite();
const letters = finite.positive().max(TEXT_SIZE_RANGE.max * 10);
const boxSchema = z.strictObject({ x: finite, y: finite, width: finite.positive(), height: finite.positive() });
const oldWords = z.union([z.string().max(OLD_WORDS_LIMIT), finite]);
const newWords = z.union([z.string().max(MAX_STEP_WORDS), finite]);

const letterPart = z.literal('label').optional();

const changeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('words'), field: z.enum(WORD_FIELDS), from: oldWords, to: newWords }),
  z.strictObject({ kind: z.literal('size'), from: letters, to: letters, part: z.enum(['number', 'label']).optional() }),
  z.strictObject({ kind: z.literal('weight'), to: z.enum(['regular', 'bold']), part: letterPart }),
  z.strictObject({ kind: z.literal('italic'), to: z.boolean(), part: letterPart }),
  z.strictObject({ kind: z.literal('align'), to: z.enum(['left', 'center', 'right']) }),
  z.strictObject({ kind: z.literal('tone'), to: z.enum(TEXT_TONES).nullable(), part: letterPart }),
  z.strictObject({ kind: z.literal('lines'), to: z.union([z.literal(1), z.literal(2)]) }),
  z.strictObject({ kind: z.literal('box'), from: boxSchema, to: boxSchema }),
]);

const id = z.string().min(1).max(ID_LIMIT);
export const textStepSchema: z.ZodType<TextStep> = z.strictObject({ id, at: z.iso.datetime(), elementId: id, frameId: id, change: changeSchema, isOwn: z.literal(true).optional() });

/** `versionId`: the rule for the ids of versions, which stands with the document. */
export const versionTextEditsSchema = (versionId: z.ZodType<string>): z.ZodType<VersionTextEdits[]> =>
  z
    .array(z.strictObject({ versionId, steps: z.array(textStepSchema).min(1).max(MAX_TEXT_STEPS) }))
    .max(MAX_VERSION_LISTS)
    .refine((edits) => new Set(edits.map((one) => one.versionId)).size === edits.length, 'The text edits of a version stand in one list');
