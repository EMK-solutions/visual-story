import { describe, expect, it } from 'vitest';
import demo from '../../../../apps/story/scripts/place-layouts.script.json';
import { crowdedSnapshots, offFrameConnectors } from '../index';
import { compileScript, parseScript } from '../verbs/script';

describe('place demo script', () => {
  const script = parseScript(demo);
  const project = compileScript(script);
  const placeSteps = script.scenes.flatMap((scene) => scene.steps).filter((step) => step.verb === 'place');

  it('compiles, with no crowded picture and no line leaving the frame', () => {
    expect(crowdedSnapshots(project)).toEqual([]);
    expect(offFrameConnectors(project)).toEqual([]);
  });

  it('opens the story without a start step', () => {
    expect(script.start).toBeUndefined();
  });

  it('has one key snapshot per place step', () => {
    const keys = project.story.snapshots.filter((still) => still.kind !== 'interim');
    expect(keys).toHaveLength(placeSteps.length);
  });
});
