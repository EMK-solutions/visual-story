import { FONT_CATALOGUE, FONT_IDS, STAGING_KINDS, THEME_PRESET_IDS, THEME_PRESETS } from '@visual-flow/story-core';
import { z } from 'zod';
import { SHAPE_WORDS } from '@/components/create/shape-words';
import { GOAL_FIELD_LIMIT, PACE_PRESETS, PART_TEXT_LIMIT, STYLE_PRESETS } from '@/lib/guide-presets';
import { DEFAULT_STORYBOARD_SETTINGS, STORYBOARD_NAME_LIMIT, THEME_CHOICE_MODEL } from '@/lib/storyboard-doc';
import { STORY_SHAPES } from '@/lib/story-format';
import { SCENE_LIMITS } from '@/lib/version-record';
import { studioTool, type StudioTool } from './tool';

/** The table *Layouts* of the spec. */
const LAYOUT_WORDS: Readonly<Record<(typeof STAGING_KINDS)[number], { fields: string; meaning: string }>> = {
  content: { fields: '', meaning: 'The animation has the whole picture' },
  speaker: { fields: '', meaning: 'The speaker fills the picture. For a scene only' },
  beside: { fields: 'side: left or right; share (in a brief only): 60 or 70', meaning: 'The speaker at one side (16:9). Default share 60' },
  stacked: { fields: 'speaker: top or bottom; share (in a brief only): 50 or 60', meaning: 'The speaker above or below (9:16). Default share 50' },
  over: { fields: 'corner: bottom-left or bottom-right', meaning: 'The speaker over the picture' },
};

function options(): object {
  const { style, pace, themeId, font, format } = DEFAULT_STORYBOARD_SETTINGS;
  return {
    styles: STYLE_PRESETS,
    paces: PACE_PRESETS,
    colours: [
      ...THEME_PRESET_IDS.map((id) => ({ id, title: THEME_PRESETS[id].title, description: THEME_PRESETS[id].description })),
      { id: THEME_CHOICE_MODEL, title: 'Let the model choose the colours', description: 'The model picks them when it makes the pictures.' },
    ],
    fonts: FONT_IDS.map((id) => ({ id, label: FONT_CATALOGUE[id].label, category: FONT_CATALOGUE[id].category })),
    shapes: STORY_SHAPES.map((id) => ({ id, title: SHAPE_WORDS[id].title, use: SHAPE_WORDS[id].use })),
    layouts: STAGING_KINDS.map((kind) => ({ kind, ...LAYOUT_WORDS[kind] })),
    defaults: { style, pace, colours: themeId, font, shape: format.shape },
    limits: { ...SCENE_LIMITS, goalField: GOAL_FIELD_LIMIT, ownInstructions: PART_TEXT_LIMIT, name: STORYBOARD_NAME_LIMIT },
  };
}

export const OPTION_TOOLS: readonly StudioTool[] = [
  studioTool({
    name: 'list_options',
    title: 'List the options',
    description:
      'What can be chosen in a brief and for a scene: styles, paces, colours, fonts, shapes, layouts, with the defaults and the limits of the texts. Call it once before you write a brief.',
    access: 'read',
    input: z.strictObject({}),
    run: async () => options(),
  }),
];
