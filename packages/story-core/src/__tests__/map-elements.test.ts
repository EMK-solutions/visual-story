import { describe, expect, it } from 'vitest';
import { projectMaps } from '../index';
import type { Element } from '../types';
import { mapElements, mapLabels, type InlineMapRegion } from '../verbs/map-elements';
import { ScriptError, compileScript, parseScript } from '../verbs/script';

const inline = (regions: Array<string | InlineMapRegion>): Element[] => mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions } });

const script = (content: Record<string, unknown>) => ({
  id: 'test',
  elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', ...content } }],
  start: { show: ['europe'], line: 'Here is Europe.' },
  scenes: [{ title: 'Only', steps: [] }],
});

function issuesOf(value: unknown): string[] {
  try {
    parseScript(value);
    return [];
  } catch (error) {
    return error instanceof ScriptError ? error.issues : [String(error)];
  }
}

describe('a map written inline', () => {
  it('becomes the map, one region per code and a name per region', () => {
    expect(inline(['FR', 'CH'])).toEqual([
      { id: 'europe', content: { kind: 'map', map: 'western-europe' } },
      { id: 'europe-fr', parentId: 'europe', content: { kind: 'map-region', region: 'western-europe/FR', nameId: 'europe-fr-name' } },
      { id: 'europe-fr-name', parentId: 'europe-fr', content: { kind: 'text', text: 'France', tone: 'light', style: 'title', align: 'center' } },
      { id: 'europe-ch', parentId: 'europe', content: { kind: 'map-region', region: 'western-europe/CH', nameId: 'europe-ch-name' } },
      { id: 'europe-ch-name', parentId: 'europe-ch', content: { kind: 'text', text: 'Switzerland', tone: 'light', style: 'title', align: 'center' } },
    ]);
  });

  it('takes a name, a figure and a tone from an object', () => {
    const [, region, name, figure] = inline([{ code: 'DE', name: 'DACH', figure: '412', tone: 'accent' }, 'FR']);
    expect(region).toEqual({ id: 'europe-de', parentId: 'europe', tone: 'accent', content: { kind: 'map-region', region: 'western-europe/DE', nameId: 'europe-de-name', figureId: 'europe-de-figure' } });
    expect(name?.content).toMatchObject({ text: 'DACH' });
    expect(figure).toMatchObject({ id: 'europe-de-figure', parentId: 'europe-de', content: { text: '412' } });
  });

  it('names regions in full or by two letters, for the map or one region, and lets your own name win', () => {
    const namesOf = (regions: Array<string | InlineMapRegion>, names?: 'full' | 'code') =>
      mapElements({ id: 'europe', content: { kind: 'map', map: 'western-europe', regions, ...(names ? { names } : {}) } }).flatMap(({ content }) => (content.kind === 'text' ? [content.text] : []));
    expect(namesOf(['FR', 'CH'], 'full')).toEqual(['France', 'Switzerland']);
    expect(namesOf(['FR', 'GB', { code: 'DE', names: 'full' }, { code: 'NL', name: 'Holland' }], 'code')).toEqual(['FR', 'UK', 'Germany', 'Holland']);
    expect(namesOf(['FR', { code: 'LU', names: 'code' }])).toEqual(['France', 'LU']);
  });

  it('reports a form of names it does not know', () => {
    expect(issuesOf(script({ regions: ['FR'], names: 'short' }))[0]).toMatch(/^elements\.0\.content\.names: .*"full"\|"code"/);
    expect(issuesOf(script({ regions: [{ code: 'FR', names: 'iso' }] }))[0]).toMatch(/^elements\.0\.content\.regions\.0\.names: .*"full"\|"code"/);
  });

  it('names the map in the message for an unknown code, and refuses an unknown map and a code listed twice', () => {
    expect(() => inline(['XX'])).toThrow('the map "western-europe" has no region "XX"; it has PT, ES, FR');
    expect(() => inline(['FR', { code: 'FR' }])).toThrow('region "FR" is listed twice');
    expect(() => mapElements({ id: 'a', content: { kind: 'map', map: 'atlantis', regions: [] } })).toThrow('unknown map "atlantis"; there is "world", "western-europe", "europe", "ch/cantons"');
  });

  it('reports a mistake in the regions instead of dropping them', () => {
    expect(issuesOf(script({ regions: ['FR', { code: 'DE', nam: 'Germany' }] }))).toEqual(['elements.0.content.regions.1: Unrecognized key: "nam"']);
    expect(issuesOf(script({ regions: [{ name: 'Germany' }] }))[0]).toContain('elements.0.content.regions.0.code');
    expect(issuesOf(script({ regions: 'FR' }))[0]).toContain('elements.0.content.regions: ');
    expect(issuesOf(script({ regions: [7] }))[0]).toContain('elements.0.content.regions.0: ');
    expect(issuesOf(script({ region: ['FR'] }))).not.toEqual([]);
  });

  it('takes a value per region, and makes the scale from them', () => {
    const [map, portugal, , ireland] = inline([{ code: 'PT', value: 0 }, { code: 'IE', value: null }, { code: 'FR', value: 10 }, { code: 'DE', value: 20 }, 'ES']);
    expect(map?.content).toEqual({ kind: 'map', map: 'western-europe', scale: { min: 0, max: 20, breaks: [10, 20] } });
    expect(portugal?.content).toMatchObject({ region: 'western-europe/PT', value: 0 });
    expect(ireland?.content).toMatchObject({ region: 'western-europe/IE', value: null });
    expect(inline(['FR'])[0]?.content).not.toHaveProperty('scale');
  });

  it('takes steps, limits and a tone for the scale, and says what is wrong with them', () => {
    const regions = [1, 2, 3, 9, 10].map((value, index) => ({ code: ['PT', 'ES', 'FR', 'DE', 'IT'][index], value }));
    const scaleOf = (scale: Record<string, unknown>) => {
      const content = compileScript(script({ regions, scale })).story.elements[0]?.content;
      return content?.kind === 'map' ? content.scale : undefined;
    };
    expect(scaleOf({ steps: 3, tone: 'accent' })).toMatchObject({ min: 1, max: 10, tone: 'accent' });
    expect(scaleOf({ breaks: [4, 8] })).toEqual({ min: 1, max: 10, breaks: [4, 8] });
    expect(() => scaleOf({ breaks: [4, 80] })).toThrow('"breaks" of its scale must be above 1 and at most 10');
    expect(() => compileScript(script({ regions: [{ code: 'FR', value: 1 }, { code: 'DE', value: 2 }] }))).toThrow('"europe": a colour scale needs at least 3 different values, not 2');
    expect(issuesOf(script({ regions, scale: { steps: 6 } }))[0]).toContain('elements.0.content.scale.steps: ');
    expect(issuesOf(script({ regions: [{ code: 'DE', value: '412' }] }))[0]).toContain('elements.0.content.regions.0.value: ');
  });

  it('keeps the labels hidden until a step shows them', () => {
    const project = compileScript(script({ regions: ['FR', { code: 'DE', figure: '412' }] }));
    expect(mapLabels(project.story.elements)).toEqual(['europe-fr-name', 'europe-de-name', 'europe-de-figure']);
    const { states } = project.story.snapshots[0]!;
    expect([states['europe-fr']?.opacity, states['europe-fr-name']?.opacity, states['europe-de-figure']?.opacity]).toEqual([1, 0, 0]);
  });

  it('names the maps a project shows, each once', () => {
    expect(projectMaps(compileScript(script({ regions: ['FR', 'DE'] })))).toEqual(['western-europe']);
    const text = { id: 'test', elements: [{ id: 'a', content: { kind: 'text', text: 'No map' } }], start: { show: ['a'], line: 'Hello.' }, scenes: [{ title: 'Only', steps: [] }] };
    expect(projectMaps(compileScript(text))).toEqual([]);
  });
});
