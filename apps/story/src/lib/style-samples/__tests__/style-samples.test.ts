import { COLOUR_TONES, DEFAULT_THEME_PRESET, THEME_PRESETS, THEME_PRESET_IDS, assembleKeyFrames, contrastRatio, drawingToneColour, parseProject, type DrawingTone, type FontId } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { STYLE_PRESETS } from '@/lib/guide-presets';
import { COLOUR_SAMPLES, SAMPLE_GROUPS, STYLE_SAMPLES, assembleSample, sampleProject, type SampleSource } from '..';
import { sampleAnswer, sampleSegments } from '../assemble';
import { at, drawing, rect } from '../shapes';

const SAMPLES = SAMPLE_GROUPS.flatMap(({ samples }) => samples);
const FONTS: readonly FontId[] = ['inter', 'jetbrains-mono'];
const HEX = /#[0-9a-f]{3,8}\b/i;

const drawnParts = ({ elements }: SampleSource) => elements.flatMap(({ content }) => (content.kind === 'drawing' ? content.parts : []));
const contents = ({ elements }: SampleSource) => elements.map(({ content }) => content);
const toneWords = (value: unknown): string[] => JSON.stringify(value).match(/tone:[a-z]+/g) ?? [];

describe('the pictures of Colours', () => {
  it('show words in every tone with a meaning, on the stage and as labels, beside a card', () => {
    const [first] = COLOUR_SAMPLES;
    const tones = COLOUR_TONES.filter((tone) => tone !== 'neutral').sort();
    const tonesOf = (kind: 'text' | 'chip') => first.elements.filter(({ content, tone }) => content.kind === kind && tone !== undefined).map(({ tone }) => tone).sort();
    expect(tonesOf('text')).toEqual(tones);
    expect(tonesOf('chip')).toEqual(tones);
    expect(contents(first).filter(({ kind }) => kind === 'plate')).toHaveLength(1);
  });

  it('show all six tones in the second picture', () => {
    expect(new Set(toneWords(COLOUR_SAMPLES[1].elements))).toEqual(new Set(COLOUR_TONES.map((tone) => `tone:${tone}`)));
  });
});

describe('the pictures of Style', () => {
  it('exist for every preset, with few things in each', () => {
    expect(Object.keys(STYLE_SAMPLES).sort()).toEqual(STYLE_PRESETS.map(({ id }) => id).sort());
    for (const sample of Object.values(STYLE_SAMPLES)) expect(sample.elements.length, sample.id).toBeLessThanOrEqual(12);
  });

  it('keep Business presentation flat: no gradient, no dark shade', () => {
    const drawings = JSON.stringify(contents(STYLE_SAMPLES.business));
    expect(drawings).not.toContain('gradients');
    expect(drawings).not.toContain('tone:dark');
  });

  it('keep the words in the drawing readable on their tile in every theme', () => {
    // `drawingContrast` skips words that lie on a shape.
    const [tile, ...parts] = drawnParts(STYLE_SAMPLES.business);
    const fills = parts.filter(({ tag }) => tag === 'text').map(({ attrs }) => attrs?.fill);
    expect(fills).toHaveLength(2);
    for (const theme of THEME_PRESET_IDS) {
      const { palette, background } = THEME_PRESETS[theme];
      const colourOf = (fill: unknown) => drawingToneColour(String(fill).replace('tone:', '') as DrawingTone, palette, background);
      for (const fill of fills) expect(contrastRatio(colourOf(fill), colourOf(tile?.attrs?.fill)), theme).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('sample pictures', () => {
  it('have their words outside of drawings, except on the coloured tile of Business presentation', () => {
    const withWords = SAMPLES.filter((sample) => drawnParts(sample).some(({ tag }) => tag === 'text')).map(({ id }) => id);
    expect(withWords).toEqual([STYLE_SAMPLES.business.id]);
  });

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

  it('takes its colours from the theme, never as hex', () => {
    expect(JSON.stringify(sample.elements)).not.toMatch(HEX);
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
