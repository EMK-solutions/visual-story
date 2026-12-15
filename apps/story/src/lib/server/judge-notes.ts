import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { judgeAnswerSchema } from '@/lib/judge-types';
import type { GalleryJudgement } from '@/lib/gallery-types';

/** Where `scripts/judge-run.ts` writes its runs (read only here). */
export const judgeNotesRoot = (): string => process.env.JUDGE_NOTES_ROOT ?? path.join(process.cwd(), 'test-runs', 'gallery-judge');

const fileSchema = z.object({ answer: judgeAnswerSchema, model: z.string() });

/** A run stamp (`2026-12-15T13-28-32.557Z`) as an ISO time; the stamp itself when it has another shape. */
function stampToIso(stamp: string): string {
  return stamp.replace(/T(\d{2})-(\d{2})-(\d{2})/, 'T$1:$2:$3');
}

/** The judge's answer for a version from the latest run that has a valid `judge.json` for it, or null. */
export async function latestJudgement(patternId: string, versionId: string, root: string = judgeNotesRoot()): Promise<GalleryJudgement | null> {
  let stamps: string[];
  try {
    stamps = (await readdir(root)).sort().reverse();
  } catch {
    return null;
  }
  for (const stamp of stamps) {
    try {
      const raw: unknown = JSON.parse(await readFile(path.join(root, stamp, patternId, versionId, 'judge.json'), 'utf8'));
      const parsed = fileSchema.safeParse(raw);
      if (parsed.success) return { ...parsed.data.answer, model: parsed.data.model, at: stampToIso(stamp) };
    } catch {
      // No file in this run, or not JSON: try the run before.
    }
  }
  return null;
}
