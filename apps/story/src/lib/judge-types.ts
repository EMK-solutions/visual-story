import { z } from 'zod';
import { STORYBOARD_ID, VERSION_ID } from '@/lib/storyboard-doc';

export const MAX_ISSUES = 12;

/** What the judge scores, 1 to 5 each (`gallery/judge-rubric.md`). */
export const JUDGE_CRITERIA = ['meaning', 'clarity', 'style', 'layout', 'flow', 'accuracy'] as const;
export type JudgeCriterion = (typeof JUDGE_CRITERIA)[number];

const scoreSchema = z.object({ score: z.number().min(1).max(5), reason: z.string() });

/** What the judge answers, as the rubric asks for it. */
export const judgeAnswerSchema = z.object({
  /** Left out in answers to the rubric before the criteria (2026-12-15). */
  scores: z.object(Object.fromEntries(JUDGE_CRITERIA.map((criterion) => [criterion, scoreSchema])) as Record<JudgeCriterion, typeof scoreSchema>).optional(),
  verdict: z.enum(['good', 'fix', 'bad']),
  summary: z.string(),
  issues: z
    .array(
      z.object({
        still: z.string(),
        point: z.number().int().min(1).max(8),
        severity: z.enum(['major', 'minor']),
        note: z.string(),
      }),
    )
    .max(MAX_ISSUES),
});
export type JudgeAnswer = z.infer<typeof judgeAnswerSchema>;

/** One drawn still sent to the judge. */
export const judgeImageSchema = z.object({ label: z.string().min(1).max(60), pngBase64: z.string().min(1) });

const providerField = z.enum(['openai', 'anthropic']);
const modelIdField = z.string().trim().max(120).optional();
const imagesField = z.array(judgeImageSchema).min(1).max(40);
/** A gallery version (as before). */
const galleryJudgeSchema = z
  .object({ patternId: z.string().regex(/^GAL-[A-Z]+-\d{2}$/), versionId: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/), provider: providerField, model: modelIdField, images: imagesField })
  .strict();
/** A version of a storyboard of the studio (SB P6). */
const storyboardJudgeSchema = z
  .object({ storyboardId: z.string().regex(STORYBOARD_ID), versionId: z.string().regex(VERSION_ID), provider: providerField, model: modelIdField, images: imagesField })
  .strict();
/** POST `/api/judge`: a gallery version or a storyboard version. A body with both ids fits neither. */
export const judgeRequestSchema = z.union([galleryJudgeSchema, storyboardJudgeSchema]);
export type JudgeRequest = z.infer<typeof judgeRequestSchema>;

/** What `/api/judge` answers on success. */
export interface JudgeResponse {
  answer: JudgeAnswer;
  provider: string;
  model: string;
  costUsd: number | null;
  seconds: number;
  calls: number;
}
