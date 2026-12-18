import { resolveWorldStates, textFont } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { FRAME_AREA_IDS, frameAreaStory } from '@/components/frame-area-demos';
import { CASE_VARIANTS, EXTRA_BOX, EXTRA_TEXTS, WRAP_WIDTHS, caseContent, caseLabel, caseStyle, measureCases, referenceProbes, variantLabel, wrapCases } from '../measure-probes';

const probes = referenceProbes();
const v3 = probes.filter(({ source }) => source !== 'extra');

describe('referenceProbes', () => {
  it('has a probe for every text and lane of the twelve stories, then the extra texts', () => {
    const counted = FRAME_AREA_IDS.flatMap((id) => {
      const { story } = frameAreaStory(id);
      const worlds = story.snapshots.map((snapshot) => resolveWorldStates(story.elements, snapshot.states));
      return story.elements.filter(({ id: elementId, content }) => (content.kind === 'text' || content.kind === 'lane') && worlds.some((world) => world[elementId] !== undefined)).map((element) => ({ source: id, element }));
    });
    expect(v3.length).toBeGreaterThanOrEqual(100);
    expect(v3).toHaveLength(counted.length);
    const laneIds = new Set(counted.filter(({ element }) => element.content.kind === 'lane').map(({ source, element }) => `${source}/${element.id}`));
    expect(laneIds.size).toBeGreaterThan(0);
    expect(v3.filter(({ kind }) => kind === 'lane').map(({ source, elementId }) => `${source}/${elementId}`).sort()).toEqual([...laneIds].sort());
    expect(new Set(v3.map(({ source }) => source))).toEqual(new Set(FRAME_AREA_IDS));
    expect(v3.every(({ box }) => Number.isFinite(box) && box > 0)).toBe(true);
    expect(v3.some(({ kind }) => kind === 'lane')).toBe(true);
    expect(probes.slice(v3.length)).toHaveLength(EXTRA_TEXTS.length);
  });

  it('divides the height of a two-line text by 1.5', () => {
    const two = v3.find(({ lines }) => lines === 2);
    expect(two).toBeDefined();
    if (!two || two.source === 'extra') return;
    const { story } = frameAreaStory(two.source);
    const heights = story.snapshots.map(({ states }) => resolveWorldStates(story.elements, states)[two.elementId]?.height);
    expect(heights.some((height) => height !== undefined && Math.abs(height / 1.5 - two.box) < 1e-6)).toBe(true);
  });

  it('adds the extra texts as body probes at box 110, ids x1 to x12, as written', () => {
    const extras = probes.slice(v3.length);
    expect(extras.map(({ elementId }) => elementId)).toEqual(Array.from({ length: 12 }, (_, i) => `x${i + 1}`));
    expect(extras.every(({ kind, box, source }) => kind === 'body' && box === EXTRA_BOX && source === 'extra')).toBe(true);
    expect(extras[10]?.text).toBe('Tabs\tand  double  spaces');
  });
});

describe('measureCases', () => {
  const cases = measureCases(probes);

  it('has 11 cases per probe, the as-drawn one first', () => {
    expect(cases).toHaveLength(probes.length * 11);
    probes.forEach((probe, index) => {
      const own = cases.slice(index * 11, index * 11 + 11);
      expect(own[0]).toMatchObject({ isAsDrawn: true, variant: { kind: probe.kind } });
      expect(own[0]?.variant.look).toBe(probe.look);
      expect(own.slice(1).every(({ isAsDrawn }) => !isAsDrawn)).toBe(true);
      expect(own.map(({ variant }) => variantLabel(variant)).sort()).toEqual(CASE_VARIANTS.map(variantLabel).sort());
    });
  });

  it('labels a variant with its look', () => {
    expect(variantLabel({ kind: 'title', look: 'bold' })).toBe('title/bold');
    expect(variantLabel({ kind: 'body' })).toBe('body');
  });
});

describe('wrapCases', () => {
  it('has three widths per probe', () => {
    const cases = wrapCases(probes);
    expect(WRAP_WIDTHS).toEqual([240, 480, 720]);
    expect(cases).toHaveLength(probes.length * 3);
    expect(cases.slice(0, 3).map(({ width }) => width)).toEqual([240, 480, 720]);
  });
});

describe('caseStyle and caseContent', () => {
  const probe = { source: 'extra', elementId: 'x1', text: 'Hello', kind: 'title', box: 110 } as const;

  it('sizes a title by its box, a body at 30, and weighs a bold caption in Lora at 700', () => {
    expect(caseStyle(probe, { kind: 'title' }, 'inter')).toMatchObject({ size: textFont(110), room: 0 });
    expect(caseStyle(probe, { kind: 'body' }, 'inter').size).toBe(30);
    expect(caseStyle(probe, { kind: 'caption', look: 'bold' }, 'lora').weight).toBe(700);
  });

  it('gives the stage content of each kind', () => {
    expect(caseContent(probe, 'lane')).toEqual({ kind: 'lane', title: 'Hello' });
    expect(caseContent(probe, 'statement')).toEqual({ kind: 'text', text: 'Hello' });
    for (const kind of ['title', 'caption', 'body'] as const) expect(caseContent(probe, kind)).toEqual({ kind: 'text', text: 'Hello', style: kind });
  });

  it('cuts the text of a label at 40 characters', () => {
    const label = caseLabel({ probe: { ...probe, text: 'x'.repeat(60) }, variant: { kind: 'title', look: 'bold' }, isAsDrawn: false });
    expect(label).toBe(`extra/x1 · title/bold · "${'x'.repeat(40)}"`);
  });
});
