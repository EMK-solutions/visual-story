import { z } from 'zod';
import { elementSchema, projectSchema } from '../validate';
import type { Element, Project, ProjectAssets, Theme } from '../types';
import { liftNested, openScene, startStory, finishStory, type StoryDraft } from './builder';
import { expandCards, inlineCardContent, inlineListContent, type ScriptElement } from './cards';
import { back, type BackStep } from './back';
import { connect, type ConnectStep } from './connect';
import { count, type CountStep } from './count';
import { decompose, recompose, type DecomposeStep, type RecomposeStep } from './decompose';
import { regroup, type RegroupStep } from './regroup';
import { boxes, type BoxesStep } from './boxes';
import { explain, type ExplainStep } from './explain';
import { focus, type FocusStep } from './focus';
import { grow, type GrowStep } from './grow';
import { highlight, type HighlightStep } from './highlight';
import { mark, type MarkStep } from './mark';
import { openMap, type OpenStep } from './open-map';
import { swap, type SwapStep } from './swap';
import { inlineMapElement, inlineMapMistakes, mapLabels } from './map-elements';
import { CORNERS } from './map-layout';
import { reshape, type ReshapeStep } from './reshape';
import { place } from './place';
import { bodyIds } from './place-layouts';
import type { PlaceStep } from './place-types';
import { ease, id, ids, interim, line, seconds, why } from './script-fields';
import { highlightStep, markStep, openStep, swapStep, tiltAngle, tiltStep } from './script-map-steps';
import { start, type StartStep } from './start';
import { MAP_SIDES } from './map-side';
import { tiltMap, type TiltStep } from './tilt-map';
import { travel, type TravelStep } from './travel';
import { drill, zoom, type ZoomStep } from './zoom';
import { isRegionInPlace } from './zoom-region';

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
  /** Every snapshot this step makes is an interim snapshot, so it is never a stop in step mode. */
  interim?: boolean;
}

export type VerbStep =
  | ({ verb: 'grow' } & GrowStep & StepTrace)
  | ({ verb: 'back' } & BackStep & StepTrace)
  | ({ verb: 'reshape' } & ReshapeStep & StepTrace)
  | ({ verb: 'zoom' } & ZoomStep & StepTrace)
  /** Legacy name of `zoom`. */
  | ({ verb: 'drill' } & ZoomStep & StepTrace)
  | ({ verb: 'travel' } & TravelStep & StepTrace)
  | ({ verb: 'explain' } & ExplainStep & StepTrace)
  | ({ verb: 'focus' } & FocusStep & StepTrace)
  | ({ verb: 'decompose' } & DecomposeStep & StepTrace)
  | ({ verb: 'regroup' } & RegroupStep & StepTrace)
  | ({ verb: 'boxes' } & BoxesStep & StepTrace)
  | ({ verb: 'recompose' } & RecomposeStep & StepTrace)
  | ({ verb: 'count' } & CountStep & StepTrace)
  | ({ verb: 'connect' } & ConnectStep & StepTrace)
  | ({ verb: 'highlight' } & HighlightStep & StepTrace)
  | ({ verb: 'mark' } & MarkStep & StepTrace)
  | ({ verb: 'open' } & OpenStep & StepTrace)
  | ({ verb: 'swap' } & SwapStep & StepTrace)
  | ({ verb: 'tilt' } & TiltStep & StepTrace)
  | ({ verb: 'place' } & PlaceStep & StepTrace);

export interface ScriptScene {
  title: string;
  steps: VerbStep[];
}

export interface StoryScript {
  id: string;
  title?: string;
  /** The request the script was written for, in the user's words. Playback ignores it. */
  intent?: string;
  /** Elements; a card, a list or a map may be written with its parts inline (`InlineCardElement`). */
  elements: ScriptElement[];
  /** Omitted when the first step is `place`, which opens the story itself. */
  start?: StartStep;
  scenes: ScriptScene[];
  theme?: Theme;
  assets?: ProjectAssets;
}

const revealKeys = z.enum(['last', 'each']);
const size = z.object({ width: z.number().positive(), height: z.number().positive() });
const area = z.enum(['full', 'top', 'bottom', 'left', 'right']);
const flat = z.enum(['row', 'column', 'grid']);
const entrance = z.enum(['fade', 'rise']);
/** `place`, a side of the view (`left` `right` `top` `bottom`), `center`, or the id of an element on screen. */
const origin = z.string().min(1);
const enterFields = {
  enterFrom: origin.optional(),
  enterStyle: z.enum(['fade', 'rise', 'pop', 'slide']).optional(),
  /** Legacy name of `enterStyle`. */
  entrance: entrance.optional(),
};
const exitFields = {
  exitTo: origin.optional(),
  exitStyle: z.enum(['fade', 'shrink', 'slide', 'scatter']).optional(),
};
const direction = z.enum(['right', 'left', 'below', 'above']);

const growStep = z.object({
  verb: z.literal('grow'),
  why,
  interim,
  group: ids,
  lines: z.array(line).min(1),
  titles: z.array(z.string().min(1)).optional(),
  arrange: flat.optional(),
  area: area.optional(),
  size: size.optional(),
  from: id.optional(),
  keys: revealKeys.optional(),
  clear: z.boolean().optional(),
  ...enterFields,
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const reshapeStep = z.object({
  verb: z.literal('reshape'),
  why,
  interim,
  group: ids,
  into: z.enum(['row', 'column', 'grid', 'cycle']),
  around: id.optional(),
  area: area.optional(),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
  path: z.enum(['straight', 'arc']).optional(),
});

const zoomFields = {
  why,
  interim,
  into: id,
  reveal: ids.optional(),
  arrange: flat.optional(),
  size: size.optional(),
  fadeFirst: z.boolean().optional(),
  ...enterFields,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  return: z.object({ line, seconds: seconds.optional() }).optional(),
};
const zoomStep = z.object({ verb: z.literal('zoom'), ...zoomFields });
const drillStep = z.object({ verb: z.literal('drill'), ...zoomFields });

/** The fields of a camera move that makes room for a picture. An authoring model does not get them. */
const cameraFields = { carry: ids.optional(), line: line.optional() };
const scriptZoomFields = {
  ...cameraFields,
  fill: z.number().min(0.1).max(1).optional(),
  others: z.enum(['keep', 'clear', 'dim', 'faint', 'fade']).optional(),
  label: z.enum(['none', 'name', 'figure']).optional(),
  revealAt: z.enum(['right', 'left']).optional(),
  tilt: tiltAngle.optional(),
  raise: z.enum(['even', 'none']).optional(),
  values: z.record(id, z.number().finite()).optional(),
  replace: z.record(id, id).optional(),
};
const scriptZoomStep = zoomStep.extend(scriptZoomFields);
const scriptDrillStep = drillStep.extend(scriptZoomFields);

const explainStep = z.object({
  verb: z.literal('explain'),
  why,
  interim,
  main: id,
  children: ids,
  layout: z.enum(['around', 'right', 'left', 'below', 'above', 'sides', 'ends', 'columns']),
  split: z.number().int().min(0).optional(),
  mainAt: z.enum(['center', 'left', 'right', 'top', 'bottom']).optional(),
  settleFirst: z.boolean().optional(),
  // `together` comes before the lines: a model whose decoding follows this
  // schema writes keys in this order, so it must choose before it writes them.
  together: z.boolean().optional(),
  keys: revealKeys.optional(),
  line: line.optional(),
  lines: z.array(line).min(1).optional(),
  connect: z.boolean().optional(),
  route: z.enum(['straight', 'elbow']).optional(),
  titles: z.array(z.string().min(1)).optional(),
  title: z.string().optional(),
  size: size.optional(),
  ...enterFields,
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const focusStep = z.object({
  verb: z.literal('focus'),
  why,
  interim,
  on: id,
  as: z.enum(['header', 'rail', 'center']).optional(),
  mode: z.enum(['zoom', 'travel']).optional(),
  to: direction.optional(),
  keep: ids.optional(),
  fadeFirst: z.boolean().optional(),
  ...exitFields,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const travelStep = z.object({
  verb: z.literal('travel'),
  why,
  interim,
  to: direction,
  typing: z.boolean().optional(),
  enter: ids.optional(),
  arrange: flat.optional(),
  area: area.optional(),
  size: size.optional(),
  keep: ids.optional(),
  drop: ids.optional(),
  ...enterFields,
  ...exitFields,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const scriptTravelStep = travelStep.extend(cameraFields);

const backStep = z.object({
  verb: z.literal('back'),
  why,
  interim,
  line: line.optional(),
  copy: z.literal(true).optional(),
  title: z.string().optional(),
  seconds: seconds.optional(),
  rest: seconds.optional(),
});

const decomposeStep = z.object({
  verb: z.literal('decompose'),
  why,
  interim,
  from: id,
  keep: ids,
  into: z.enum(['header', 'rail', 'center']).optional(),
  fadeFirst: z.boolean().optional(),
  ...exitFields,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

/** With a corner for a region of a map. An authoring model does not get maps yet. */
const scriptDecomposeStep = decomposeStep.extend({ into: z.enum(['header', 'rail', 'center', 'corner']).optional(), at: z.enum(CORNERS).optional() });

const boxesStep = z.object({
  verb: z.literal('boxes'),
  why,
  interim,
  boxes: ids,
  header: id.optional(),
  fill: id.optional(),
  add: ids.optional(),
  room: z.enum(['shown', 'all']).optional(),
  align: z.enum(['top', 'center']).optional(),
  scale: z.number().min(0.3).max(3).optional(),
  keys: revealKeys.optional(),
  ...enterFields,
  lines: z.array(line).min(1),
  titles: z.array(z.string().min(1)).optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const regroupStep = z.object({
  verb: z.literal('regroup'),
  why,
  interim,
  group: ids,
  keep: z.string().min(1).optional(),
  arrange: z.enum(['row', 'column', 'grid', 'cycle']).optional(),
  hub: id.optional(),
  drop: z.array(id).optional(),
  scale: z.number().min(0.5).max(2).optional(),
  fadeFirst: z.boolean().optional(),
  ...enterFields,
  ...exitFields,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const recomposeStep = z.object({
  verb: z.literal('recompose'),
  why,
  interim,
  into: id,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const countStep = z.object({
  verb: z.literal('count'),
  why,
  interim,
  values: z.record(id, z.number().finite()),
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const connectStep = z.object({
  verb: z.literal('connect'),
  why,
  interim,
  links: ids,
  line,
  title: z.string().optional(),
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const percents = z.array(z.number().positive().max(100)).min(1);
const itemScale = z.number().min(0.3).max(3);
const gridCell = z.enum(['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right']);

/** Strict, so a misspelled field is an issue instead of a picture that ignores it. `assertBody` checks which fields a layout reads. */
const placeBody = z.strictObject({
  layout: z.enum(['center', 'row', 'column', 'columns', 'grid', 'sidebar', 'ring', 'sequence', 'timeline', 'tree', 'compare', 'sides', 'cycle']),
  items: ids.optional(),
  columns: z.array(z.array(id)).min(1).optional(),
  rows: z.array(z.array(id)).min(1).optional(),
  headers: ids.optional(),
  direction: z.enum(['across', 'down']).optional(),
  divider: id.optional(),
  main: id.optional(),
  widths: percents.optional(),
  heights: percents.optional(),
  gridColumns: z.number().int().min(1).max(4).optional(),
  at: z.record(id, gridCell).optional(),
  connect: z.boolean().optional(),
  size: z.enum(['small', 'normal', 'large', 'hero']).optional(),
  scale: itemScale.optional(),
  bigger: id.optional(),
  mainScale: itemScale.optional(),
  inside: z.record(id, ids).optional(),
});

const placeStep = z.object({
  verb: z.literal('place'),
  why,
  interim,
  picture: z.strictObject({
    title: z.strictObject({ items: ids, layout: z.enum(['row', 'columns', 'grid']).optional(), scale: itemScale.optional(), bigger: id.optional() }).optional(),
    body: placeBody.optional(),
    as: z.record(id, z.enum(['whole', 'icon', 'title', 'box', 'container'])).optional(),
    leaving: z.record(id, ids).optional(),
    room: z.literal('picture').optional(),
    shapes: z.record(id, z.strictObject({ width: z.number().positive().optional(), height: z.number().positive().optional(), variant: z.enum(['icon-left', 'icon-top']).optional(), isCaptionOneLine: z.literal(true).optional(), isFlagUnder: z.literal(true).optional(), layout: z.enum(['column', 'row', 'grid']).optional() })).optional(),
    titleSize: z.literal('new').optional(),
    asList: ids.optional(),
    asText: ids.optional(),
    dimmed: ids.optional(),
    quiet: ids.optional(),
  }),
  others: z.enum(['leave', 'keep', 'dim']).optional(),
  stay: ids.optional(),
  mapAt: z.enum(MAP_SIDES).optional(),
  reveal: z.enum(['one-by-one', 'together']).optional(),
  // `place` says how many it needs. None: the picture brings nothing new, and rests in silence.
  lines: z.array(line),
  rest: seconds.optional(),
  keys: revealKeys.optional(),
  titles: z.array(z.string().min(1)).optional(),
  typing: z.boolean().optional(),
  counting: z.boolean().optional(),
  pace: z.enum(['quick', 'steady']).optional(),
  opening: z.string().optional(),
  ...enterFields,
  ...exitFields,
  seconds: seconds.optional(),
  ease: ease.optional(),
});

const inlineListElement = z.object({
  id,
  content: inlineListContent,
  tone: elementSchema.shape.tone,
  parentId: id.optional(),
});

const inlineCardElement = z.object({
  id,
  content: inlineCardContent,
  tone: elementSchema.shape.tone,
  fit: elementSchema.shape.fit,
  parentId: id.optional(),
});

const startStep = z.object({
  show: ids,
  typing: z.boolean().optional(),
  arrange: flat.optional(),
  area: area.optional(),
  mapAt: z.enum(MAP_SIDES).optional(),
  size: size.optional(),
  line,
  title: z.string().optional(),
  interim,
});

const commonSteps = [growStep, reshapeStep, explainStep, focusStep, regroupStep, boxesStep, recomposeStep, countStep, connectStep] as const;
/** Steps an authoring model may write. `place`, `back` and silent camera moves are not among them: they are what a storyboard spec compiles to. Nor are `highlight`, `mark`, `open`, `swap` and `tilt`. */
const agentSteps = [growStep, reshapeStep, zoomStep, drillStep, travelStep, explainStep, focusStep, decomposeStep, regroupStep, boxesStep, recomposeStep, countStep, connectStep] as const;

export const storyScriptSchema = z.object({
  id,
  title: z.string().optional(),
  intent: z.string().max(2000).optional(),
  elements: z.array(z.union([inlineCardElement, inlineListElement, inlineMapElement, elementSchema])).min(1),
  start: startStep.optional(),
  scenes: z
    .array(
      z.object({
        title: z.string().min(1),
        steps: z.array(z.discriminatedUnion('verb', [...commonSteps, scriptDecomposeStep, scriptZoomStep, scriptDrillStep, scriptTravelStep, backStep, placeStep, highlightStep, markStep, openStep, swapStep, tiltStep])),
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
  z.object({ kind: z.literal('group'), titleId: id.optional(), layout: z.enum(['column', 'row', 'grid']).optional() }),
  inlineCardContent.omit({ width: true, height: true, titleLines: true, caption: true, captionLines: true, isCaptionOneLine: true, number: true, flagWidth: true, isFlagUnder: true }).extend({ icon: icon.optional() }),
  inlineListContent,
  z.object({
    kind: z.literal('stat'),
    value: z.number().finite(),
    label: z.string().min(1),
    prefix: z.string().optional(),
    suffix: z.string().optional(),
    decimals: z.number().int().min(0).max(6).optional(),
  }),
  z.object({ kind: z.literal('chip'), text: z.string().min(1), icon: icon.optional() }),
]);

export const agentScriptSchema = storyScriptSchema
  .omit({ theme: true, assets: true })
  .extend({
    elements: z.array(z.object({ id, content: agentContent, tone: tone.optional(), parentId: id.optional() })).min(1),
    start: startStep,
    scenes: z.array(z.object({ title: z.string().min(1), steps: z.array(z.discriminatedUnion('verb', agentSteps)) })).min(1),
  });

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
    const issues = parsed.error.issues.flatMap((issue) => inlineMapMistakes(value, issue.path) ?? [issue]);
    throw new ScriptError([...new Set(issues.map((issue) => `${issue.path.join('.') || 'script'}: ${issue.message}`))]);
  }
  // The schema mirrors `StoryScript`; the cast only bridges zod's structural output type.
  return parsed.data as StoryScript;
}

/**
 * Run one verb step on a draft. Elements the step acts on that sit inside a
 * composite are lifted out of it first, so every verb accepts nested ids. Only a zoom
 * into a region leaves it in its place on the map.
 */
export function applyVerb(draft: StoryDraft, step: VerbStep): StoryDraft {
  assertOnMap(draft.elements, step.verb, movedIds(step));
  const staysOnMap = (id: string): boolean => (step.verb === 'zoom' || step.verb === 'drill') && id === step.into && isRegionInPlace(draft, id);
  return runVerb(liftNested(draft, actedOn(step).filter((id) => !staysOnMap(id))), step);
}

/** Ids a step moves or keeps that may already be on screen inside a composite. */
function actedOn(step: VerbStep): string[] {
  switch (step.verb) {
    case 'focus':
      return [step.on, ...(step.keep ?? [])];
    case 'explain':
      return [step.main];
    case 'zoom':
    case 'drill':
      return [step.into, ...(step.carry ?? [])];
    case 'reshape':
      return [...step.group, ...(step.around ? [step.around] : [])];
    case 'travel':
      return [...(step.keep ?? []), ...(step.drop ?? []), ...(step.carry ?? [])];
    case 'place':
      return placedIds(step);
    case 'grow':
    case 'regroup':
    case 'boxes':
    case 'decompose':
    case 'recompose':
    case 'count':
    case 'connect':
    case 'highlight':
    case 'mark':
    case 'open':
    case 'swap':
    case 'tilt':
    case 'back':
      return [];
  }
}

/** A marker and its labels have their place and their size from the map, so no verb takes them out of it. */
function assertOnMap(elements: readonly Element[], verb: string, ids: readonly string[]): void {
  const labels = new Map(elements.flatMap(({ id, content }) => (content.kind === 'marker' ? [content.nameId, content.figureId].map((label) => [label, id] as const) : [])));
  for (const id of ids) {
    const marker = labels.get(id);
    if (marker !== undefined) throw new Error(`"${verb}": "${id}" is a label of the marker "${marker}"; it stays on its map`);
    if (elements.find((element) => element.id === id)?.content.kind === 'marker') throw new Error(`"${verb}": "${id}" is a marker; it stays on its map`);
  }
}

/** Ids a step gives a place of their own, also those that are not on screen yet. */
function movedIds(step: VerbStep): string[] {
  switch (step.verb) {
    case 'grow':
      return step.group;
    case 'explain':
      return [step.main, ...step.children];
    case 'zoom':
    case 'drill':
      return [step.into, ...(step.carry ?? []), ...(step.reveal ?? [])];
    case 'travel':
      return [...actedOn(step), ...(step.enter ?? [])];
    case 'decompose':
      return step.keep;
    case 'regroup':
      return [...step.group, ...(step.hub ? [step.hub] : []), ...(step.drop ?? [])];
    case 'boxes':
      return [...step.boxes, ...(step.header ? [step.header] : []), ...(step.add ?? [])];
    case 'focus':
    case 'reshape':
    case 'place':
    case 'recompose':
    case 'count':
    case 'connect':
    case 'highlight':
    case 'mark':
    case 'open':
    case 'swap':
    case 'tilt':
    case 'back':
      return actedOn(step);
  }
}

function open(draft: StoryDraft, opening: StartStep): StoryDraft {
  assertOnMap(draft.elements, 'start', opening.show);
  return start(draft, opening);
}

/** Every element a picture lists. */
function placedIds({ picture }: PlaceStep): string[] {
  const { main, items } = picture.body ? bodyIds(picture.body) : { main: undefined, items: [] };
  return [...(picture.title?.items ?? []), ...(main ? [main] : []), ...items];
}

function runVerb(draft: StoryDraft, step: VerbStep): StoryDraft {
  switch (step.verb) {
    case 'grow':
      return grow(draft, step);
    case 'reshape':
      return reshape(draft, step);
    case 'zoom':
      return zoom(draft, step);
    case 'drill':
      return drill(draft, step);
    case 'travel':
      return travel(draft, step);
    case 'explain':
      return explain(draft, step);
    case 'focus':
      return focus(draft, step);
    case 'decompose':
      return decompose(draft, step);
    case 'regroup':
      return regroup(draft, step);
    case 'boxes':
      return boxes(draft, step);
    case 'recompose':
      return recompose(draft, step);
    case 'count':
      return count(draft, step);
    case 'connect':
      return connect(draft, step);
    case 'highlight':
      return highlight(draft, step);
    case 'mark':
      return mark(draft, step);
    case 'open':
      return openMap(draft, step);
    case 'swap':
      return swap(draft, step);
    case 'tilt':
      return tiltMap(draft, step);
    case 'place':
      return place(draft, step);
    case 'back':
      return back(draft, step);
  }
}

/**
 * Script → project. A verb that cannot apply (an unknown id, a zoom past 4×)
 * fails with the scene and step that caused it, so an agent can fix that step.
 */
export function compileScript(value: unknown): Project {
  const script = parseScript(value);
  const opening = script.start;
  if (!opening && script.scenes[0]?.steps[0]?.verb !== 'place') {
    throw new ScriptError(['start: the story opens with "start", or with a "place" step first']);
  }
  const elements = expandCards(script.elements);
  let draft = startStory({
    id: script.id,
    elements,
    revealLater: [...revealedByGrow(script, elements), ...drawnByConnect(script), ...mapLabels(elements)],
    withoutRoom: cardParts(script, elements),
    ...(script.title ? { title: script.title } : {}),
    ...(script.theme ? { theme: script.theme } : {}),
    ...(script.assets ? { assets: script.assets } : {}),
  });
  script.scenes.forEach((scene, sceneIndex) => {
    draft = openScene(draft, scene.title);
    if (sceneIndex === 0 && opening) draft = asInterim(draft, located(() => open(draft, opening), 'start'), opening.interim);
    scene.steps.forEach((step, stepIndex) => {
      draft = asInterim(draft, located(() => applyVerb(draft, step), `scenes.${sceneIndex}.steps.${stepIndex} (${step.verb})`), step.interim);
    });
  });
  return finishStory(draft);
}

/**
 * Children of a composite that a `grow` step (or `boxes`, or the `inside` of `place`) names wait hidden in their place
 * until that step reveals them (a list built one row at a time).
 */
function revealedByGrow(script: StoryScript, elements: readonly Element[]): string[] {
  const nested = new Set(elements.filter((element) => element.parentId != null).map((element) => element.id));
  return script.scenes.flatMap((scene) =>
    scene.steps.flatMap((step) =>
      step.verb === 'grow' ? step.group.filter((member) => nested.has(member)) : step.verb === 'boxes' ? (step.add ?? []) : step.verb === 'place' ? Object.values(step.picture.body?.inside ?? {}).flat() : [],
    ),
  );
}

/** Parts of a card that the `inside` of a picture names: until then the card has the size it has without them. */
function cardParts(script: StoryScript, elements: readonly Element[]): string[] {
  const cards = new Set(elements.filter(({ content }) => content.kind === 'card').map(({ id }) => id));
  return script.scenes.flatMap((scene) => scene.steps.flatMap((step) => (step.verb === 'place' ? Object.entries(step.picture.body?.inside ?? {}) : []))).flatMap(([id, parts]) => (cards.has(id) ? parts : []));
}

/** Connectors a `connect` step draws wait for that step. */
function drawnByConnect(script: StoryScript): string[] {
  return script.scenes.flatMap((scene) => scene.steps.flatMap((step) => (step.verb === 'connect' ? step.links : [])));
}

/** With `interim`, the snapshots a step added become interim snapshots. */
function asInterim(before: StoryDraft, after: StoryDraft, interim: boolean | undefined): StoryDraft {
  if (!interim) return after;
  const known = new Set(before.snapshots.map((snapshot) => snapshot.id));
  return {
    ...after,
    snapshots: after.snapshots.map((snapshot) => (known.has(snapshot.id) ? snapshot : { ...snapshot, kind: 'interim' as const })),
  };
}

function located(run: () => StoryDraft, where: string): StoryDraft {
  try {
    return run();
  } catch (error) {
    throw new ScriptError([`${where}: ${error instanceof Error ? error.message : String(error)}`]);
  }
}
