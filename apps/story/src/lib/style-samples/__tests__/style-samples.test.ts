import { DEFAULT_THEME_PRESET, THEME_PRESETS, THEME_PRESET_IDS, assembleKeyFrames, drawingContrast, parseProject, type DrawingNode, type FontId } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { SAMPLE_GROUPS, assembleSample, sampleProject, type SampleSource } from '..';
import { sampleAnswer, sampleSegments } from '../assemble';
import { at, drawing, rect } from '../shapes';

const SAMPLES = SAMPLE_GROUPS.flatMap(({ samples }) => samples);
const FONTS: readonly FontId[] = ['inter', 'jetbrains-mono'];
const HEX = /#[0-9a-f]{3,8}\b/i;

const nodesOf = (nodes: readonly DrawingNode[]): DrawingNode[] => nodes.flatMap((node) => [node, ...nodesOf('children' in node ? (node.children ?? []) : [])]);

describe('sample pictures', () => {
  it('have ids of their own', () => {
    const ids = SAMPLES.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives an error with the sample and the reason when a source has no project', () => {
    const unknownColour = drawing('scene', [rect(0, 0, 100, 100, 'red')]);
    const broken: SampleSource = { id: 'broken', title: 'Broken', elements: [unknownColour], states: { scene: at(0, 0, 1920, 1080) } };
    expect(() => sampleProject(broken, 'midnight', 'inter')).toThrow('The sample "broken" gives no project');
  });
});

describe.each(SAMPLES.map((sample) => [sample.id, sample] as const))('sample %s', (_id, sample) => {
  it('has a box inside the frame for every element, and no other box', () => {
    const elementIds = sample.elements.map(({ id }) => id);
    expect(new Set(elementIds).size).toBe(elementIds.length);
    expect(Object.keys(sample.states).sort()).toEqual([...elementIds].sort());
    const outside = Object.entries(sample.states).filter(([, box]) => box.x < 0 || box.y < 0 || box.x + box.width > 1920 || box.y + box.height > 1080);
    expect(outside).toEqual([]);
  });

  it('assembles without faults in every theme, in a narrow and a wide font', () => {
    const { project, faults } = assembleSample(sample);
    expect(project).not.toBeNull();
    expect(faults).toEqual([]);
    for (const theme of THEME_PRESET_IDS) {
      for (const font of FONTS) expect(assembleKeyFrames(sampleAnswer(sample), sampleSegments(sample), sample.id, { theme, font }).faults, `${theme}, ${font}`).toEqual([]);
    }
  });

  it('is a project the player reads', () => {
    expect(() => parseProject(JSON.parse(JSON.stringify(assembleSample(sample).project)))).not.toThrow();
  });

  it('takes its colours from the theme and keeps words out of drawings', () => {
    expect(JSON.stringify(sample.elements)).not.toMatch(HEX);
    const nodes = sample.elements.flatMap(({ content }) => (content.kind === 'drawing' ? nodesOf(content.parts) : []));
    expect(nodes.filter(({ tag }) => tag === 'text')).toEqual([]);
    for (const theme of THEME_PRESET_IDS) expect(drawingContrast(sampleProject(sample, theme, 'inter')), theme).toEqual({ faults: [], warnings: [] });
  });

  it('is assembled once and never changed by a theme or font', () => {
    const first = assembleSample(sample);
    const before = JSON.stringify(first);
    const drawn = sampleProject(sample, 'forest', 'lora');
    expect(drawn.theme).toMatchObject({ palette: THEME_PRESETS.forest.palette, background: THEME_PRESETS.forest.background, font: 'lora' });
    expect(assembleSample(sample)).toBe(first);
    expect(JSON.stringify(first)).toBe(before);
  });

  it('shows the default theme when the model chooses the colours', () => {
    expect(sampleProject(sample, 'model', 'inter')).toEqual(sampleProject(sample, DEFAULT_THEME_PRESET, 'inter'));
    expect(DEFAULT_THEME_PRESET).toBe('midnight');
  });
});
