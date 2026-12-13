import { describe, expect, it } from 'vitest';
import { NAME_LIMITS, compileScript, getMap, nameAdvice } from '../index';
import type { InlineMapRegion } from '../verbs/map-elements';
import { light, mapStory } from './map-helpers';

const CODES = getMap('western-europe')!.regions.map(({ code }) => code);
const ids = (codes: readonly string[]): string[] => codes.map((code) => `europe-${code.toLowerCase()}`);
const regions = (count: number, names: 'full' | 'code' = 'full'): InlineMapRegion[] => CODES.slice(0, count).map((code) => ({ code, names }));
/** Advice for a story that lights these regions with their names in one step. */
const adviceFor = (all: InlineMapRegion[]) => nameAdvice(mapStory([light(ids(all.map(({ code }) => code)))], all).project);

describe('nameAdvice', () => {
  it('says nothing for five names', () => {
    expect(adviceFor(regions(5))).toEqual([]);
  });

  it('advises against six, in words, with what to do about it', () => {
    const [advice, ...rest] = adviceFor(regions(6));
    expect(rest).toEqual([]);
    expect(advice).toMatchObject({ snapshotId: 'test-s2', fullNames: 6, codes: 0, count: 6 });
    expect(advice?.message).toContain('shows 6 names on the map at once');
    expect(advice?.message).toContain(`keep to ${NAME_LIMITS.most}, and ${NAME_LIMITS.ideal} or fewer is best`);
    expect(advice?.suggestions.map(({ kind }) => kind)).toEqual(['name-fewer', 'use-codes', 'dim-others', 'split-picture']);
  });

  it('counts a two-letter name as half: ten are fine, eleven are not', () => {
    expect(adviceFor(regions(10, 'code'))).toEqual([]);
    const [advice] = adviceFor(regions(11, 'code'));
    expect(advice).toMatchObject({ fullNames: 0, codes: 11, count: 5.5 });
    expect(advice?.message).toContain('keep to 10 two-letter names');
    expect(advice?.suggestions.map(({ kind }) => kind)).not.toContain('use-codes');
  });

  it('adds full and two-letter names up', () => {
    const mixed = (full: number): InlineMapRegion[] => regions(6).map((region, index) => (index < full ? region : { ...region, names: 'code' }));
    expect(adviceFor(mixed(4))).toEqual([]);
    expect(adviceFor(mixed(5))).toMatchObject([{ fullNames: 5, codes: 1, count: 5.5 }]);
  });

  it('ignores names that have stepped back', () => {
    const { project } = mapStory([light(ids(CODES.slice(0, 4))), light(ids(CODES.slice(4, 8)), { others: 'dim' })], regions(8));
    expect(nameAdvice(project)).toEqual([]);
  });

  it('ignores names that do not show: all countries lit, two of them named', () => {
    const { project } = mapStory([light('europe', { label: 'none' }), light(['europe-de', 'europe-fr'])], regions(13));
    expect(nameAdvice(project)).toEqual([]);
  });

  it('has nothing to say about any committed script', () => {
    const scripts = import.meta.glob('../../../../apps/story/scripts/*.script.json', { eager: true, import: 'default' });
    expect(Object.keys(scripts).length).toBeGreaterThan(10);
    for (const [path, script] of Object.entries(scripts)) expect(nameAdvice(compileScript(script)), path).toEqual([]);
  });
});
