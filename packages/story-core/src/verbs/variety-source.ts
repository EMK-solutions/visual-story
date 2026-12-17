import { viaName } from '../layouts/via';
import { layoutOf, type StoryboardSpec } from '../storyboard-spec';
import type { StoryScript } from './script';

/** What a spec says about the variety of its story. */
export interface SpecCounts {
  layouts: Record<string, number>;
  vias: Record<string, number>;
  reveals: Record<string, number>;
  /** Key snapshots that set `bigger`: the spec has no highlight, this is its way to stress one item. */
  biggers: number;
  /** Key snapshots with `others: dim`. */
  dims: number;
  looks: Record<string, number>;
}

/** What a script says about the variety of its story. */
export interface ScriptCounts {
  /** Steps by verb; a `place` step by `place <layout>`. */
  verbs: Record<string, number>;
  enterFrom: Record<string, number>;
  enterStyle: Record<string, number>;
}

function tally(values: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const value of values) counts[value] = (counts[value] ?? 0) + 1;
  return counts;
}

/** Counts of the choices a spec makes. A reveal that is not written is `one-by-one`, the default of `place`. */
export function specCounts(spec: StoryboardSpec): SpecCounts {
  const snapshots = spec.scenes.flatMap(({ snapshots: found }) => found);
  return {
    layouts: tally(snapshots.map((snapshot) => layoutOf(snapshot) ?? 'none')),
    vias: tally(snapshots.map(({ via }) => viaName(via))),
    reveals: tally(snapshots.map(({ reveal }) => reveal ?? 'one-by-one')),
    biggers: snapshots.filter(({ bigger }) => bigger !== undefined).length,
    dims: snapshots.filter(({ others }) => others === 'dim').length,
    looks: tally(snapshots.flatMap(({ look }) => look ?? [])),
  };
}

/** Counts of the verbs of a script, and of how its steps enter. */
export function scriptCounts(script: StoryScript): ScriptCounts {
  const steps = script.scenes.flatMap((scene) => scene.steps);
  const entering = steps.flatMap((step) => ('enterFrom' in step || 'enterStyle' in step || 'entrance' in step ? [step] : []));
  return {
    verbs: tally(steps.map((step) => (step.verb === 'place' && step.picture.body?.layout ? `place ${step.picture.body.layout}` : step.verb))),
    enterFrom: tally(entering.flatMap((step) => ('enterFrom' in step && step.enterFrom ? [step.enterFrom] : []))),
    enterStyle: tally(entering.flatMap((step) => ('enterStyle' in step && step.enterStyle ? [step.enterStyle] : 'entrance' in step && step.entrance ? [step.entrance] : []))),
  };
}
