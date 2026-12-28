import { z } from 'zod';
import { storyLayoutSchema, type StoryLayout } from '@/lib/story-format';

/**
 * What one version of a story was made from: the speech script and the instructions guide (an always-included core,
 * parameters with presets, notes of the author by scope), and who made it. Kept beside a gallery version as
 * `<version>.input.json`; the exact prompt the model read is `<version>.prompt.json`. Several versions of one use case
 * are variants: the same script with other instructions or another model. Shown by "What the model was given".
 */

export const INPUT_SCHEMA = 1;

/** Where a note of the author applies: all their stories, this story, one scene, one key snapshot. */
export const NOTE_SCOPES = ['author', 'story', 'scene', 'snapshot'] as const;
export type NoteScope = (typeof NOTE_SCOPES)[number];

export const guideNoteSchema = z.object({
  scope: z.enum(NOTE_SCOPES),
  /** A scene's or key snapshot's title as the author named it; left out for `author` and `story`. */
  target: z.string().min(1).optional(),
  /** A scene's speech segments, numbered from 1 in the script. */
  segments: z.array(z.number().int().min(1)).optional(),
  text: z.string().min(1),
});
export type GuideNote = z.infer<typeof guideNoteSchema>;

/** One parameter of the guide (style, pace, colours, …): the preset chosen, and the author's own text when it overrides the preset. */
export const guideParamSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]*$/),
  preset: z.string().min(1),
  text: z.string().min(1).optional(),
});
export type GuideParam = z.infer<typeof guideParamSchema>;

export const generationInputSchema = z.object({
  schema: z.literal(INPUT_SCHEMA),
  /** A model through its API, a model working as an agent (it may read and write files), or a person. */
  made: z.enum(['model', 'agent', 'hand']),
  /** The answer format: spec v3 (areas), a storyboard of the studio (key frames, ADR-010), mixed mode, a storyboard spec, a free scene. */
  format: z.enum(['v3', 'key-frames', 'mixed', 'spec', 'free']),
  script: z.object({ segments: z.array(z.string()) }),
  /** The shape of the story and the layout of each scene (`format` is the answer's); left out for 16:9 without a speaker. */
  layout: storyLayoutSchema.optional(),
  /** Left out for a version written by hand. */
  guide: z
    .object({
      /** The always-included core, as a path from `apps/story`. */
      core: z.string().min(1),
      /** Short hash of the whole system prompt the model read. */
      version: z.string().min(1),
      params: z.array(guideParamSchema),
      notes: z.array(guideNoteSchema),
    })
    .optional(),
  model: z.object({ provider: z.string(), id: z.string().min(1), label: z.string().min(1) }).optional(),
  run: z
    .object({
      /** ISO time the version was made. */
      at: z.string(),
      attempts: z.number().int().min(0),
      /** Faults left in the answer the version shows. */
      faults: z.number().int().min(0),
      costUsd: z.number().nullable(),
      seconds: z.number().min(0),
      /** The run file under `test-runs/` (not in git). */
      file: z.string().optional(),
      /** What the author should look at in review: words in a theme's meaning colour that show little (never sent to the model). Omitted: none. */
      warnings: z.array(z.string()).optional(),
      /** What the checks found in each answer, in order: a list with faults cost another answer. Omitted: nothing found, or a version made before this was kept. */
      answers: z.array(z.object({ faults: z.array(z.string()) })).optional(),
    })
    .optional(),
  /** Anything else worth knowing, in a sentence. */
  note: z.string().optional(),
});
export type GenerationInput = z.infer<typeof generationInputSchema>;

/** The prompt exactly as the model read it. */
export const promptRecordSchema = z.object({ guideVersion: z.string(), system: z.string(), user: z.string() });
export type PromptRecord = z.infer<typeof promptRecordSchema>;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Who made it, in a few words: "GPT-6.2 Sol", "Opus 5.5 (agent)", "by hand". */
export function madeBy(input: GenerationInput): string {
  if (input.made === 'hand') return 'by hand';
  const label = input.model?.label ?? 'a model';
  return input.made === 'agent' ? `${label} (agent)` : label;
}

/** What the author added to the script and the guide's core: "words only", or "style note, 2 scene notes". */
export function authorAdded(input: GenerationInput): string {
  const notes = input.guide?.notes ?? [];
  const parts = NOTE_SCOPES.flatMap((scope) => {
    const count = notes.filter((note) => note.scope === scope).length;
    return count === 0 ? [] : [scope === 'story' || scope === 'author' ? `${scope} note${count === 1 ? '' : 's'}` : plural(count, `${scope} note`)];
  });
  const overridden = (input.guide?.params ?? []).filter((param) => param.text !== undefined).map((param) => `own ${param.name}`);
  const added = [...overridden, ...parts];
  return added.length === 0 ? 'words only' : added.join(', ');
}

/** `9:16`, `16:9 with a speaker`, `9:16 with a speaker`. */
const layoutChip = ({ shape, scenes }: StoryLayout): string => (scenes.some(({ staging }) => staging.kind !== 'content') ? `${shape} with a speaker` : shape);

/** The short chips of a record: who made it, each parameter's preset, the layout when it has one, what the author added. */
export function inputChips(input: GenerationInput): string[] {
  const params = (input.guide?.params ?? []).map((param) => `${param.name}: ${param.text === undefined ? param.preset : `own (${param.preset})`}`);
  return [madeBy(input), ...params, ...(input.layout === undefined ? [] : [layoutChip(input.layout)]), ...(input.made === 'hand' ? [] : [authorAdded(input)])];
}

/** The facets two variants can differ in, each as a comparable value. */
function facets(input: GenerationInput): Record<string, string> {
  const notes = input.guide?.notes ?? [];
  const params = Object.fromEntries((input.guide?.params ?? []).map((param) => [param.name, `${param.preset}|${param.text ?? ''}`]));
  return {
    'made by': madeBy(input),
    format: input.format,
    script: input.script.segments.join('\n'),
    layout: input.layout === undefined ? '' : JSON.stringify(input.layout),
    // The core file only: its hash changes with every parameter, which are facets of their own.
    guide: input.guide?.core ?? 'none',
    ...params,
    'notes of the author': JSON.stringify(notes),
  };
}

/**
 * For each version a model made: the facets in which it differs from at least one other version a model made, in a
 * fixed order. A version made by hand is no variant of the instructions and is left out; a version alone gets nothing.
 */
export function inputDifferences(inputs: ReadonlyMap<string, GenerationInput>): Map<string, string[]> {
  const all = [...inputs].filter(([, input]) => input.made !== 'hand').map(([id, input]) => [id, facets(input)] as const);
  const names = [...new Set(all.flatMap(([, values]) => Object.keys(values)))];
  return new Map(
    all.map(([id, values]) => [id, names.filter((name) => all.some(([other, theirs]) => other !== id && (theirs[name] ?? '') !== (values[name] ?? '')))]),
  );
}
