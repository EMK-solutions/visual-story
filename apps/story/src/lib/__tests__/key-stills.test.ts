import { describe, expect, it } from 'vitest';
import { keySnapshotGroups, stopTime, storylineOutline } from '@visual-flow/story-core';
import { frameAreaStory } from '@/components/frame-area-demos';
import { keyStillsOf } from '../key-stills';

describe('keyStillsOf', () => {
  const project = frameAreaStory('fa-launch-review');
  const stills = keyStillsOf(project);
  const scenes = storylineOutline(project).scenes.map((scene) => keySnapshotGroups(scene));
  const groups = scenes.flat();

  it('lists the four key snapshots of a story, labelled by scene and frame with their titles', () => {
    expect(stills).toHaveLength(4);
    const labels = scenes.flatMap((keys, sceneIndex) => keys.map((group, frameIndex) => `${sceneIndex + 1}.${frameIndex + 1} ${group.key.title}`));
    expect(stills.map((still) => still.label)).toEqual(labels);
    // Launch review has four scenes of one key frame each.
    expect(stills.map((still) => still.label.split(' ')[0])).toEqual(['1.1', '2.1', '3.1', '4.1']);
  });

  it('places each still at the stop time of its key group, in order', () => {
    const times = stills.map((still) => still.time);
    expect(times).toEqual(groups.map((group) => stopTime(group.key)));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(times).size).toBe(times.length);
  });

  it('gives every still its own id', () => {
    expect(new Set(stills.map((still) => still.id)).size).toBe(stills.length);
  });
});
