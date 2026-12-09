import { z } from 'zod';
import { elementSchema, projectSchema } from '../validate';
import type { Element, Project, ProjectAssets, Theme } from '../types';
import { openScene, startStory, finishStory, type StoryDraft } from './builder';
import { drill, type DrillStep } from './drill';
import { grow, type GrowStep } from './grow';
import { reshape, type ReshapeStep } from './reshape';
import { start, type StartStep } from './start';
import { travel, type TravelStep } from './travel';

/**
 * A story script is what an authoring agent writes: elements, an opening still,
 * and scenes of verb steps. It holds no coordinates. `compileScript` turns it
 * into a project; the script itself is not stored on the project.
 */

/**
 * Authoring trace: why the agent chose this step. Playback ignores it; it is kept
 * so variants can be compared and a step can be regenerated with its reason.
 */
export interface StepTrace {
  why?: string;
}

export type VerbStep =
  | ({ verb: 'grow' } & GrowStep & StepTrace)
  | ({ verb: 'reshape' } & ReshapeStep & StepTrace)
  | ({ verb: 'drill' } & DrillStep & StepTrace)
  | ({ verb: 'travel' } & TravelStep & StepTrace);

export interface ScriptScene {
  title: string;
  steps: VerbStep[];
}

export interface StoryScript {
  id: string;
  title?: string;
  /** The request the script was written for, in the user's words. Playback ignores it. */
  intent?: string;
  elements: Element[];
  start: StartStep;
  scenes: ScriptScene[];
  theme?: Theme;
  assets?: ProjectAssets;
}

const id = z.string().min(1);
const ids = z.array(id).min(1);
const line = z.string().min(1);
const seconds = z.number().positive().max(10);
const size = z.object({ width: z.number().positive(), height: z.number().positive() });
const area = z.enum(['full', 'top', 'bottom', 'left', 'right']);
const flat = z.enum(['row', 'column', 'grid']);
const ease = z.enum(['linear', 'arrive', 'settle', 'depart']);
const entrance = z.enum(['fade', 'rise']);
const why = z.string().max(500).optional();

const growStep = z.object({
  verb: z.literal('grow'),
  why,
  group: ids,
  lines: z.array(line).min(1),
  titles: z.array(z.string().min(1)).optional(),
  arrange: flat.optional(),
  area: area.optional(),
  size: size.optional(),
  entrance: entrance.optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const reshapeStep = z.object({
  verb: z.literal('reshape'),
  why,
  group: ids,
  into: z.enum(['row', 'column', 'grid', 'cycle']),
  around: id.optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
  path: z.enum(['straight', 'arc']).optional(),
});

const drillStep = z.object({
  verb: z.literal('drill'),
  why,
  into: id,
  reveal: ids.optional(),
  arrange: flat.optional(),
  size: size.optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  return: z.object({ line, seconds: seconds.optional() }).optional(),
});

const travelStep = z.object({
  verb: z.literal('travel'),
  why,
  to: z.enum(['right', 'left', 'below', 'above']),
  enter: ids.optional(),
  arrange: flat.optional(),
  area: area.optional(),
  size: size.optional(),
  keep: ids.optional(),
  entrance: entrance.optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const startStep = z.object({
  show: ids,
  arrange: flat.optional(),
  area: area.optional(),
  size: size.optional(),
  line,
  title: z.string().optional(),
});

export const storyScriptSchema = z.object({
  id,
  title: z.string().optional(),
  intent: z.string().max(2000).optional(),
  elements: z.array(elementSchema).min(1),
  start: startStep,
  scenes: z
    .array(
      z.object({
        title: z.string().min(1),
        steps: z.array(z.discriminatedUnion('verb', [growStep, reshapeStep, drillStep, travelStep])),
      }),
    )
    .min(1),
  theme: projectSchema.shape.theme,
  assets: projectSchema.shape.assets,
});

/**
 * The narrower form an authoring model is asked for: the element kinds that need
 * no coordinates (no paths, lanes or plates), and no theme or assets.
 * Every script it accepts is also a `StoryScript`.
 */
const tone = z.enum(['primary', 'accent', 'neutral', 'surface', 'ink', 'positive', 'warning', 'negative']);
const icon = z.string().regex(/^lucide:[a-z0-9-]+$/);
const agentContent = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('icon'), icon }),
  z.object({ kind: z.literal('icon-label'), icon, label: z.string().min(1) }),
  z.object({ kind: z.literal('shape'), shape: z.enum(['rect', 'rounded', 'circle', 'pill']), label: z.string().optional() }),
  z.object({ kind: z.literal('text'), text: z.string().min(1) }),
  z.object({ kind: z.literal('detail'), icon, title: z.string().min(1), body: z.string().min(1) }),
  z.object({ kind: z.literal('connector'), fromId: id, toId: id, arrow: z.enum(['end', 'none']).optional(), flow: z.literal('forward').optional() }),
]);

export const agentScriptSchema = storyScriptSchema
  .omit({ theme: true, assets: true })
  .extend({ elements: z.array(z.object({ id, content: agentContent, tone: tone.optional() })).min(1) });

/** JSON Schema of `agentScriptSchema`, for a model API that constrains its output to a schema. */
export function agentScriptJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(agentScriptSchema, { unrepresentable: 'any' }) as Record<string, unknown>;
}

export class ScriptError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Story script is not valid:\n${issues.join('\n')}`);
    this.name = 'ScriptError';
    this.issues = issues;
  }
}

/** Check a script's shape. Issues name the path that is wrong. */
export function parseScript(value: unknown): StoryScript {
  const parsed = storyScriptSchema.safeParse(value);
  if (!parsed.success) {
    throw new ScriptError(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'script'}: ${issue.message}`));
  }
  // The schema mirrors `StoryScript`; the cast only bridges zod's structural output type.
  return parsed.data as StoryScript;
}

/** Run one verb step on a draft. */
export function applyVerb(draft: StoryDraft, step: VerbStep): StoryDraft {
  switch (step.verb) {
    case 'grow':
      return grow(draft, step);
    case 'reshape':
      return reshape(draft, step);
    case 'drill':
      return drill(draft, step);
    case 'travel':
      return travel(draft, step);
  }
}

/**
 * Script → project. A verb that cannot apply (an unknown id, a zoom past 4×)
 * fails with the scene and step that caused it, so an agent can fix that step.
 */
export function compileScript(value: unknown): Project {
  const script = parseScript(value);
  let draft = startStory({
    id: script.id,
    elements: script.elements,
    ...(script.title ? { title: script.title } : {}),
    ...(script.theme ? { theme: script.theme } : {}),
    ...(script.assets ? { assets: script.assets } : {}),
  });
  script.scenes.forEach((scene, sceneIndex) => {
    draft = openScene(draft, scene.title);
    if (sceneIndex === 0) draft = located(() => start(draft, script.start), 'start');
    scene.steps.forEach((step, stepIndex) => {
      draft = located(() => applyVerb(draft, step), `scenes.${sceneIndex}.steps.${stepIndex} (${step.verb})`);
    });
  });
  return finishStory(draft);
}

function located(run: () => StoryDraft, where: string): StoryDraft {
  try {
    return run();
  } catch (error) {
    throw new ScriptError([`${where}: ${error instanceof Error ? error.message : String(error)}`]);
  }
}
