import { describe, expect, it } from 'vitest';
import { compileScript, getMap, projectDuration, regionInk, regionLabelsFit, resolveTimeline, stateAt } from '../index';
import type { Project } from '../types';
import type { InlineMapRegion } from '../verbs/map-elements';
import { light, mapStory } from './map-helpers';

const DARK = { color: '#0f172a', edge: 1 };
const WHITE = { color: '#ffffff', edge: 0 };
const ALL = getMap('western-europe')!.regions.map(({ code }) => code);
const onLight = (project: Project, palette: Record<string, string> = {}): Project => ({ ...project, theme: { palette, background: '#f8fafc' } });
const story = (regions: Array<string | InlineMapRegion>, palette?: Record<string, string>): Project => onLight(mapStory([], regions).project, palette);
const inkOf = (project: Project, code: string, highlight = 1) => regionInk(project, `europe-${code.toLowerCase()}`, highlight);

describe('the ink of a region on a light stage', () => {
  it('is white where the name stays on its strong country, and dark where it reaches over the border', () => {
    const project = story(ALL);
    const isWhite = (code: string): boolean => inkOf(project, code)?.color === WHITE.color;
    expect(ALL.filter(isWhite).sort()).toEqual(['AT', 'DE', 'ES', 'FR', 'GB', 'IT']);
    expect(ALL.filter((code) => !isWhite(code)).map((code) => inkOf(project, code))).toEqual(Array(7).fill(DARK));
  });

  it('follows the words that are there: short ones fit a small country, long ones no large one', () => {
    expect(inkOf(story([{ code: 'CH', names: 'code' }]), 'CH')).toEqual(WHITE);
    expect(inkOf(story([{ code: 'FR', name: 'France and all its overseas regions' }]), 'FR')).toEqual(DARK);
    expect(inkOf(story([{ code: 'FR', figure: '368' }]), 'FR')).toEqual(WHITE);
    expect(inkOf(story([{ code: 'FR', figure: '368 million EUR' }]), 'FR')).toEqual(DARK);
  });

  it('is white for North Rhine-Westphalia, also with its figure: a browser breaks its name after the hyphen', () => {
    const states = (figure?: string): Project =>
      onLight(compileScript({ id: 'states', elements: [{ id: 's', content: { kind: 'map', map: 'de/laender', regions: [{ code: 'NW', ...(figure ? { figure } : {}) }] } }], start: { show: ['s'], line: 'States.' }, scenes: [{ title: 'One', steps: [] }] }));
    for (const figure of [undefined, '92 M']) expect(regionInk(states(figure), 's-nw', 1)).toEqual(WHITE);
  });

  it('is dark under a country, however short the words are', () => {
    expect(inkOf(story([{ code: 'LU', name: 'l' }]), 'LU')).toEqual(DARK);
  });

  it('is dark on a colour on which dark words read better', () => {
    const byValue = story([{ code: 'ES', value: 1 }, { code: 'GB', value: 20 }, { code: 'FR', value: 400 }, { code: 'DE', value: null }]);
    expect(['ES', 'GB', 'FR', 'DE'].map((code) => inkOf(byValue, code))).toEqual([DARK, DARK, WHITE, DARK]);
    expect(inkOf(story(['FR'], { primary: '#f59e0b' }), 'FR')).toEqual(DARK);
    expect(inkOf(story(['FR'], { primary: '#7f1d1d' }), 'FR')).toEqual(WHITE);
  });

  it('follows how far the labels fit in the view of the moment, when that is given', () => {
    const project = story([{ code: 'FR' }, { code: 'CH' }]);
    expect(inkOf(project, 'CH')).toEqual(DARK);
    const fitting = (fits: number) => regionInk(project, 'europe-ch', 1, fits);
    expect([fitting(0), fitting(1)]).toEqual([DARK, WHITE]);
    expect(fitting(0.5)).toEqual({ color: '#878b95', edge: 0.25 });
    expect(regionInk(project, 'europe-fr', 1, 0)).toEqual(DARK);
    // A quiet country has dark names however well they fit.
    expect(regionInk(project, 'europe-ch', 0, 1)).toEqual(DARK);
  });

  it('is white with a dark edge on a photo, whatever the tone of its country is', () => {
    const withPhoto = story([{ code: 'CH', photo: 'alps.jpg' }, { code: 'FR', photo: 'alps.jpg', tone: 'warning' }, 'DE']);
    const ink = (highlight: number, fits: number) => regionInk(withPhoto, 'europe-ch', highlight, fits)!;
    expect(ink(1, 1)).toEqual({ ...WHITE, shade: 1 });
    expect(inkOf(withPhoto, 'FR')).toEqual({ ...WHITE, shade: 1 });
    // Quiet, stepped back, or with its name beside it: dark, as without a photo.
    for (const [highlight, fits] of [[0, 1], [0.35, 1], [1, 0]] as const) expect(ink(highlight, fits)).toEqual({ ...DARK, shade: 0 });
    for (const share of Array.from({ length: 101 }, (_, index) => index / 100)) {
      for (const { edge, shade } of [ink(share, 1), ink(1, share)]) expect(Math.min(edge, shade!)).toBeLessThan(0.3);
    }
    expect(inkOf(withPhoto, 'DE')).toEqual(WHITE);
    expect(regionInk(mapStory([], [{ code: 'FR', photo: 'alps.jpg' }]).project, 'europe-fr', 1)).toBeUndefined();
  });

  it('knows whether the labels fit at a zoom', () => {
    const project = story([{ code: 'CH' }, { code: 'LU' }, { code: 'BE', name: 'LU' }]);
    expect([1, 6.5].map((zoom) => regionLabelsFit(project, 'europe-ch', zoom))).toEqual([false, true]);
    // Only at 8 times, where its name lies on it.
    expect([6, 8].map((zoom) => regionLabelsFit(project, 'europe-lu', zoom))).toEqual([false, true]);
    expect([6, 8].map((zoom) => regionLabelsFit(story([{ code: 'LU', names: 'code' }]), 'europe-lu', zoom))).toEqual([true, true]);
    expect(() => regionLabelsFit(project, 'europe')).toThrow('"europe" is not a region');
  });

  it('leaves air at the edges of the land when asked for', () => {
    const fitting = (code: string, room?: number) => regionLabelsFit(story(ALL), `europe-${code.toLowerCase()}`, 1, false, room);
    expect(ALL.filter((code) => fitting(code)).sort()).toEqual(['AT', 'DE', 'ES', 'FR', 'GB', 'IT']);
    expect(ALL.filter((code) => fitting(code, 0.8)).sort()).toEqual(['DE', 'ES', 'FR', 'IT']);
  });

  it('is left to the stage when that is dark', () => {
    expect(regionInk(mapStory([], ['FR']).project, 'europe-fr', 1)).toBeUndefined();
  });

  it('is dark on a quiet country and on one that has stepped back', () => {
    for (const highlight of [0, 0.35]) expect(inkOf(story(['FR']), 'FR', highlight)).toEqual(DARK);
  });

  it('changes a little from frame to frame while the focus passes, both ways, and the same at a time', () => {
    const project = onLight(mapStory([light(['europe-fr', 'europe-de']), light('europe-fr', { others: 'dim' }), light('europe-de', { others: 'dim' })]).project);
    const whiteness = (seconds: number, id: string): number => {
      const highlight = stateAt(project, seconds).elements.find(({ elementId }) => elementId === id)!.highlight!;
      return (parseInt(regionInk(project, id, highlight)!.color.slice(1, 3), 16) - 15) / 240;
    };
    const frames = Array.from({ length: Math.floor(projectDuration(project) * 60) }, (_, index) => index / 60);
    for (const id of ['europe-fr', 'europe-de']) {
      const way = frames.map((seconds) => whiteness(seconds, id));
      expect(Math.max(...way.slice(1).map((each, index) => Math.abs(each - way[index]!)))).toBeLessThan(0.15);
      expect([Math.min(...way), Math.max(...way)]).toEqual([0, 1]);
      expect([...frames].reverse().map((seconds) => whiteness(seconds, id)).reverse()).toEqual(way);
    }
    const last = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
    const end = last.startSeconds + last.durationSeconds;
    expect([whiteness(last.startSeconds, 'europe-fr'), whiteness(end, 'europe-fr')]).toEqual([1, 0]);
    expect([whiteness(last.startSeconds, 'europe-de'), whiteness(end, 'europe-de')]).toEqual([0, 1]);
  });
});
