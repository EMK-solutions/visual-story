import { z } from 'zod';
import type { SceneNote } from '@visual-flow/story-core';
import { THEME_PRESET_IDS } from '@visual-flow/story-core';
import { GOAL_FIELD_LIMIT, PART_TEXT_LIMIT } from '@/lib/guide-presets';
import { SCENE_ID, SCENE_LIMITS } from '@/lib/version-record';
import { GUIDE_PARTS } from './mixed-guide';

/** Fields and texts the agent routes share (`/api/mixed-agent`, `/api/v3-agent`), so both read and answer alike. */

/** What is wrong with the "layout" of a body that does not read, when that is its first fault; else null. */
export function layoutFault({ issues }: z.ZodError): string | null {
  const [first] = issues;
  return first?.path[0] === 'layout' ? `Wrong "layout": ${first.message}.` : null;
}

/** Parts of the guide chosen for this run; omitted ones are the defaults. */
export const guideSettingsField = z
  .object({
    style: z.enum(GUIDE_PARTS.style).optional(),
    pace: z.enum(GUIDE_PARTS.pace).optional(),
    colours: z.enum(GUIDE_PARTS.colours).optional(),
    author: z.string().trim().min(1).max(2000).optional(),
    /** The author's own text of the style or pace part; replaces the part file's text. */
    styleText: z.string().trim().min(1).max(PART_TEXT_LIMIT).optional(),
    paceText: z.string().trim().min(1).max(PART_TEXT_LIMIT).optional(),
    goal: z
      .strictObject({
        audience: z.string().trim().max(GOAL_FIELD_LIMIT),
        takeaway: z.string().trim().max(GOAL_FIELD_LIMIT),
        purpose: z.string().trim().max(GOAL_FIELD_LIMIT),
      })
      .optional(),
    /** A theme preset of the studio; omitted, the model chooses the palette. */
    theme: z.enum(THEME_PRESET_IDS).optional(),
  })
  .strict()
  .optional();

/** The author's scenes: what each should show, and the segments it speaks (1-based). */
export const scenesField = z
  .array(z.object({ title: z.string().trim().min(1).max(200), description: z.string().max(3000), first: z.number().int().min(1), last: z.number().int().min(1) }).strict())
  .max(12)
  .optional();

/** The scenes of a storyboard an author ticked (SS P5). */
export const sceneIdsField = z
  .array(z.string().regex(SCENE_ID))
  .min(1)
  .max(SCENE_LIMITS.scenes)
  .refine((ids) => new Set(ids).size === ids.length, 'A scene is named once');

/** The scenes take the segments in order, from the first to the last. */
export function scenesInOrder(scenes: readonly SceneNote[], count: number): boolean {
  const broken = scenes.some((scene, index) => scene.first > scene.last || scene.last > count || scene.first !== (index === 0 ? 1 : (scenes[index - 1]?.last ?? 0) + 1));
  return !broken && (scenes.length === 0 || scenes.at(-1)?.last === count);
}

/** The note after an answer with faults, in the same chat. */
export const retryNote = (faults: readonly string[]): string => `## Faults of your last answer\n\n${faults.join('\n')}\n\nFix them and answer with the whole corrected JSON object, nothing else.`;
