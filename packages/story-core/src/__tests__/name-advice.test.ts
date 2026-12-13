import { describe, expect, it } from 'vitest';
import { NAME_LIMITS, compileScript, getMap, nameAdvice } from '../index';
import type { InlineMapMarker, InlineMapRegion } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { OFFICES, OFFICE_IDS, light, mapStory, mark, officeStory } from './map-helpers';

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
    expect(advice).toMatchObject({ snapshotId: 'test-s2', fullNames: 6, markers: 0, codes: 0, count: 6 });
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

  describe('with markers', () => {
    const six: InlineMapMarker[] = [...OFFICES, { name: 'Lyon', lon: 4.84, lat: 45.76 }];

    it('counts their names in full: five are fine, six are not', () => {
      expect(nameAdvice(officeStory([mark('europe')]).project)).toEqual([]);
      const [advice, ...rest] = nameAdvice(officeStory([mark('europe')], [], six).project);
      expect(rest).toEqual([]);
      expect(advice).toMatchObject({ fullNames: 6, markers: 6, codes: 0, count: 6 });
      expect(advice?.message).toContain('shows 6 names of countries and markers on the map at once');
      // There is no two-letter name for a city.
      expect(advice?.suggestions.map(({ kind }) => kind)).toEqual(['name-fewer', 'dim-others', 'split-picture']);
    });

    it('counts a short name in full too', () => {
      const short = six.map((marker, index) => ({ ...marker, name: `C${index}` }));
      expect(nameAdvice(officeStory([mark('europe')], [], short).project)).toMatchObject([{ markers: 6, codes: 0, count: 6 }]);
    });

    it('adds them to the names of countries: five countries and one marker are too many', () => {
      const countries = ids(CODES.slice(0, 5));
      const story = (steps: VerbStep[]) => nameAdvice(officeStory(steps, regions(5)).project);
      expect(story([light(countries)])).toEqual([]);
      const [advice] = story([light(countries), mark('europe-zurich')]);
      expect(advice).toMatchObject({ fullNames: 6, markers: 1, count: 6 });
      expect(advice?.suggestions.map(({ kind }) => kind)).toContain('use-codes');
    });

    it('ignores names that have stepped back, do not show or are outside the view', () => {
      expect(nameAdvice(officeStory([mark(OFFICE_IDS), light('europe-zurich', { others: 'dim' }), mark('europe-lyon')], [], six).project)).toEqual([]);
      expect(nameAdvice(officeStory([mark('europe', { label: 'none' })], [], six).project)).toEqual([]);
      const { project } = officeStory([mark('europe')], [], six);
      const close = { ...project, story: { ...project.story, snapshots: project.story.snapshots.map((still) => ({ ...still, camera: { x: 900, y: 400, width: 480, height: 270 } })) } };
      expect(nameAdvice(close)).toEqual([]);
    });
  });

  // One test per script: together they come near the time limit on a slow computer.
  const scripts = import.meta.glob('../../../../apps/story/scripts/*.script.json', { eager: true, import: 'default' });
  it.each(Object.keys(scripts))('has nothing to say about %s', (path) => {
    expect(nameAdvice(compileScript(scripts[path]))).toEqual([]);
  });

  it('was asked about every committed script', () => {
    expect(Object.keys(scripts).length).toBeGreaterThan(10);
  });
});
