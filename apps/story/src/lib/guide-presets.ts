import type { ThemePresetId } from '@visual-flow/story-core';

/**
 * The style and pace presets the author picks in the storyboard studio, and what a request to an agent
 * route says about the guide. Client-safe (no Node imports): the studio shows this catalogue; the part
 * files that carry each preset's instructions are read by `lib/server/mixed-guide.ts`.
 */

export const STYLE_IDS = ['business', 'explainer', 'editorial', 'data-story', 'freestyle'] as const;
export type StylePresetId = (typeof STYLE_IDS)[number];
/** The order of today's `GUIDE_PARTS.pace`. */
export const PACE_IDS = ['calm', 'lively', 'by-content'] as const;
export type PacePresetId = (typeof PACE_IDS)[number];

export interface GuidePreset<Id extends string> {
  id: Id;
  title: string;
  description: string;
}

/** Shown in this order. */
export const STYLE_PRESETS: readonly GuidePreset<StylePresetId>[] = [
  { id: 'business', title: 'Business presentation', description: 'Clean shapes and icons in a few colours. At most about six things in a picture, and one of them leads. People are symbols, nothing is cartoon-like.' },
  { id: 'explainer', title: 'Explainer', description: 'Friendly and clear, with drawn objects that show how a thing works.' },
  { id: 'editorial', title: 'Editorial', description: 'Calm and led by type: large words, few shapes, lots of space.' },
  { id: 'data-story', title: 'Data story', description: 'Numbers and charts lead every picture. Words explain what the figures mean.' },
  { id: 'freestyle', title: 'Freestyle', description: 'The model decides how everything looks and moves. More camera and motion, fewer layouts, no cartoon-like drawings.' },
];

/** Shown in this order: calm, balanced, lively. */
export const PACE_PRESETS: readonly GuidePreset<PacePresetId>[] = [
  { id: 'calm', title: 'Calm', description: 'Quiet motion. Only what the line is about moves, and the camera mostly keeps still.' },
  { id: 'by-content', title: 'Balanced', description: 'Chosen scene by scene: calm for figures and status, lively for change, flow and plans.' },
  { id: 'lively', title: 'Lively', description: 'Every picture grows out of the one before, and things that are alike arrive one after another.' },
];

/** Characters of an own style or pace text. */
export const PART_TEXT_LIMIT = 4000;
/** Characters of one goal field. */
export const GOAL_FIELD_LIMIT = 300;

/** What the author wants the story to do; '' is not given. */
export interface StoryGoal {
  audience: string;
  takeaway: string;
  purpose: string;
}

export const EMPTY_GOAL: StoryGoal = { audience: '', takeaway: '', purpose: '' };

/** 'Audience: …', 'The one takeaway: …', 'What it is for: …' for the fields that are not blank, trimmed, in this order. */
export function goalLines(goal: StoryGoal | undefined): string[] {
  if (goal === undefined) return [];
  const fields: readonly (readonly [string, string])[] = [
    ['Audience', goal.audience],
    ['The one takeaway', goal.takeaway],
    ['What it is for', goal.purpose],
  ];
  return fields.flatMap(([label, value]) => (value.trim() === '' ? [] : [`${label}: ${value.trim()}`]));
}

/** What a request to an agent route says about the guide (the `guide` body field). */
export interface GuideRequest {
  style: StylePresetId;
  pace: PacePresetId;
  /** The author's own text of the style part; replaces the part file's text. */
  styleText?: string;
  paceText?: string;
  /** Given only when one of its fields is not blank. */
  goal?: StoryGoal;
  /** Omitted: the model chooses the palette. */
  theme?: ThemePresetId;
}
