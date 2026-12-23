import { DEMO_FRAME, VERTICAL_FRAME, isLandscape, stagingSchema, type Frame, type Staging } from '@visual-flow/story-core';
import { z } from 'zod';

/**
 * The shape of a story and where a speaker is seen in it (ADR-015): what the author chose in Brief and Script, and
 * what a run or a version was made with. A choice is stored as it was made and fitted to the shape when it is used,
 * so trying the other shape and going back loses nothing. Pure and client-safe.
 */

export const STORY_SHAPES = ['16:9', '9:16'] as const;
export type StoryShape = (typeof STORY_SHAPES)[number];

/** What the author chose in Brief. `staging`: the usual layout of a scene; never `speaker`. */
export interface StoryFormat {
  shape: StoryShape;
  staging: Staging;
}

export const DEFAULT_STORY_FORMAT: StoryFormat = { shape: '16:9', staging: { kind: 'content' } };

/** The layout of the scene with the segments `first` to `last`, both included, numbered from 1. */
export interface StagedScene {
  first: number;
  last: number;
  staging: Staging;
}

/** What a run or a version was made with: one entry per scene. */
export interface StoryLayout {
  shape: StoryShape;
  scenes: StagedScene[];
}

const CONTENT: Staging = { kind: 'content' };

export const storyFormatSchema: z.ZodType<StoryFormat> = z.strictObject({
  shape: z.enum(STORY_SHAPES),
  staging: stagingSchema.refine((staging) => staging.kind !== 'speaker', 'The usual layout of a story cannot be the speaker alone'),
});

/** `beside` is for 16:9 and `stacked` for 9:16; the other layouts are for both. */
export const fitsShape = ({ kind }: Staging, shape: StoryShape): boolean => !(kind === 'beside' && shape === '9:16') && !(kind === 'stacked' && shape === '16:9');

const segmentNumberSchema = z.number().int().min(1);

export const storyLayoutSchema: z.ZodType<StoryLayout> = z
  .strictObject({
    shape: z.enum(STORY_SHAPES),
    scenes: z.array(z.strictObject({ first: segmentNumberSchema, last: segmentNumberSchema, staging: stagingSchema })),
  })
  .superRefine(({ shape, scenes }, ctx) => {
    scenes.forEach(({ first, last, staging }, index) => {
      const before = scenes[index - 1]?.last ?? 0;
      if (last < first || first <= before) ctx.addIssue({ code: 'custom', path: ['scenes', index], message: 'The scenes stand in order, without an overlap' });
      if (!fitsShape(staging, shape)) ctx.addIssue({ code: 'custom', path: ['scenes', index, 'staging'], message: `The layout "${staging.kind}" does not fit a story in ${shape}` });
    });
  });

export const frameOfShape = (shape: StoryShape): Frame => (shape === '16:9' ? DEMO_FRAME : VERTICAL_FRAME);

export const shapeOfFrame = (frame: Frame): StoryShape => (isLandscape(frame) ? '16:9' : '9:16');

/** The layout as it is used in this shape: a speaker at the side stands below in 9:16, one above or below stands on the left in 16:9. */
export function fittedStaging(staging: Staging, shape: StoryShape): Staging {
  if (fitsShape(staging, shape)) return staging;
  return shape === '9:16' ? { kind: 'stacked', speaker: 'bottom' } : { kind: 'beside', side: 'left' };
}

/** The layout with the room for the animation that `other` has: its share when it is of the same kind, else the default. */
export function withRoomOf(staging: Staging, other: Staging): Staging {
  if (staging.kind === 'beside') {
    const share = other.kind === 'beside' ? other.share : undefined;
    return { kind: 'beside', side: staging.side, ...(share === undefined ? {} : { share }) };
  }
  if (staging.kind === 'stacked') {
    const share = other.kind === 'stacked' ? other.share : undefined;
    return { kind: 'stacked', speaker: staging.speaker, ...(share === undefined ? {} : { share }) };
  }
  return staging;
}

/**
 * The layout a scene has now: its own choice, else the usual one, fitted to the shape. The room for the animation is
 * always the story's, which is the only one an author can set; a share stored on a scene is ignored.
 */
export function stagingOfScene(scene: { staging?: Staging }, format: StoryFormat): Staging {
  const usual = fittedStaging(format.staging, format.shape);
  return scene.staging === undefined ? usual : withRoomOf(fittedStaging(scene.staging, format.shape), usual);
}

/** Undefined for 16:9 with `content` everywhere: nothing is stored or said then. */
export function storyLayout(shape: StoryShape, scenes: readonly StagedScene[]): StoryLayout | undefined {
  if (shape === '16:9' && scenes.every(({ staging }) => staging.kind === 'content')) return undefined;
  return { shape, scenes: scenes.map(({ first, last, staging }) => ({ first, last, staging })) };
}

/** Whether a layout says it for all of a script: no scenes, or scenes that take the segments 1 to `count` in order without a gap. */
export function layoutFitsSegments({ scenes }: StoryLayout, count: number): boolean {
  if (scenes.length === 0) return true;
  return scenes.every(({ first, last }, index) => first === (scenes[index - 1]?.last ?? 0) + 1 && last >= first) && scenes.at(-1)?.last === count;
}

/** A layout given beside the words of a run, as a run keeps it: without scenes no speaker is seen anywhere; undefined for a plain 16:9 story. */
export const layoutOfWords = ({ shape, scenes }: StoryLayout, count: number): StoryLayout | undefined =>
  storyLayout(shape, scenes.length === 0 ? [{ first: 1, last: count, staging: CONTENT }] : scenes);

/** 16:9 without scenes for a version that says nothing. */
export const layoutOfVersion = ({ input }: { input: { layout?: StoryLayout } }): StoryLayout => input.layout ?? { shape: '16:9', scenes: [] };

/** The staging of a segment by its number; `content` outside every range. */
export const stagingAt = ({ scenes }: StoryLayout, segment: number): Staging => scenes.find(({ first, last }) => first <= segment && segment <= last)?.staging ?? CONTENT;
