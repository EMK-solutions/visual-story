import { describe, expect, it } from 'vitest';
import { storyLines } from '@visual-flow/story-core';
import { assembleMixedProject } from '../mixed-story';
import { boxDemos } from '../box-demos';
import { boxDemoStory, BOX_DEMO_PROJECTS } from '../../../components/box-demos';

describe('the growing boxes demos (Patterns / Containers)', () => {
  it.each(boxDemos().map((demo) => [demo.id, demo] as const))('%s assembles to the project file the player shows', (_id, demo) => {
    const segments = demo.words.map((text, index) => ({ id: `s${index + 1}`, text }));
    const project = assembleMixedProject(demo.answer, segments, demo.id).parts[0]?.project;
    expect(project).toBeTruthy();
    expect(JSON.parse(JSON.stringify(project))).toEqual(BOX_DEMO_PROJECTS[demo.id]);
  });

  it.each(boxDemos().map((demo) => [demo.id, demo] as const))('%s speaks its words in order', (id, demo) => {
    expect(storyLines(boxDemoStory(id)).map((line) => line.text)).toEqual(demo.words);
  });
});
