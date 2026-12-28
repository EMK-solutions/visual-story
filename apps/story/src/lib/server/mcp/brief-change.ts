import { FONT_IDS, THEME_PRESET_IDS, stagingSchema } from '@visual-flow/story-core';
import { z } from 'zod';
import { GOAL_FIELD_LIMIT, PACE_IDS, PART_TEXT_LIMIT, STYLE_IDS } from '@/lib/guide-presets';
import { STORY_SHAPES } from '@/lib/story-format';
import { STORYBOARD_NAME_LIMIT, THEME_CHOICE_MODEL, type PresetChoice, type StoryboardSettings } from '@/lib/storyboard-doc';

/** Fields of a brief, and the settings with them. Pure: the settings given in are never changed. */

const NAME_FAULT = `The name must be 1 to ${STORYBOARD_NAME_LIMIT} characters.`;

export const nameField = z.string().trim().min(1, NAME_FAULT).max(STORYBOARD_NAME_LIMIT, NAME_FAULT).describe('Name of the storyboard');

const goalField = (words: string) => z.string().max(GOAL_FIELD_LIMIT).optional().describe(`${words}; "" clears it`);

const ownText = z
  .string()
  .max(PART_TEXT_LIMIT)
  .refine((text) => text.trim() !== '', 'Own instructions cannot be blank; null resets to the preset')
  .nullable()
  .optional()
  .describe("Own instructions in place of the preset's; null resets to the preset");

const presetChange = <Id extends string>(ids: readonly [Id, ...Id[]]) =>
  z.strictObject({ presetId: z.enum(ids).optional().describe('A preset of list_options'), text: ownText });

const usualLayout = stagingSchema.refine((staging) => staging.kind !== 'speaker', 'The usual layout of a story cannot be the speaker alone');

export const briefFields = {
  goal: z
    .strictObject({ audience: goalField('Who it is for'), takeaway: goalField('The one takeaway'), purpose: goalField('What it is for') })
    .optional()
    .describe('What the story should do; only the given fields change'),
  style: presetChange(STYLE_IDS).optional().describe('The style of the pictures'),
  pace: presetChange(PACE_IDS).optional().describe('How lively the motion is'),
  colours: z.enum([...THEME_PRESET_IDS, THEME_CHOICE_MODEL]).optional().describe('A theme of list_options, or model: let the model choose'),
  font: z.enum(FONT_IDS).optional().describe('A font of list_options'),
  format: z
    .strictObject({
      shape: z.enum(STORY_SHAPES).optional().describe('The shape of the picture'),
      layout: usualLayout.optional().describe('The usual layout of a scene; never the speaker alone'),
    })
    .optional()
    .describe('Shape and usual layout'),
};

export const briefSchema = z.strictObject(briefFields);

export type BriefChange = z.output<typeof briefSchema>;

interface PresetChange<Id extends string> {
  presetId?: Id;
  text?: string | null;
}

/** Own instructions were written for the preset before, so another preset drops them, as in the studio. */
function choiceWith<Id extends string>(choice: PresetChoice<Id>, change: PresetChange<Id> = {}): PresetChoice<Id> {
  const presetId = change.presetId ?? choice.presetId;
  const kept = presetId === choice.presetId ? choice.text : undefined;
  const text = change.text === undefined ? kept : (change.text ?? undefined);
  return { presetId, ...(text === undefined ? {} : { text }) };
}

/** Only the given fields change; `model` always stays. A stored layout that does not fit a new shape is fitted where it is used. */
export function withBrief(settings: StoryboardSettings, change: BriefChange): StoryboardSettings {
  const { goal, style, pace, colours, font, format } = change;
  return {
    ...settings,
    goal: { ...settings.goal, ...goal },
    style: choiceWith(settings.style, style),
    pace: choiceWith(settings.pace, pace),
    themeId: colours ?? settings.themeId,
    font: font ?? settings.font,
    format: { shape: format?.shape ?? settings.format.shape, staging: format?.layout ?? settings.format.staging },
  };
}
