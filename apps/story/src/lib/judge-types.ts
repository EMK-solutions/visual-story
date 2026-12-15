import { z } from 'zod';

export const MAX_ISSUES = 12;

/** What the judge answers, as the rubric asks for it. */
export const judgeAnswerSchema = z.object({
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

/** POST `/api/judge`. */
export const judgeRequestSchema = z
  .object({
    patternId: z.string().regex(/^GAL-[A-Z]+-\d{2}$/),
    versionId: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/),
    provider: z.enum(['openai', 'anthropic']),
    model: z.string().trim().max(120).optional(),
    images: z.array(judgeImageSchema).min(1).max(40),
  })
  .strict();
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
