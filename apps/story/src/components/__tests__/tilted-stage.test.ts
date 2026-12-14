import { compileScript, projectDuration, resolveTimeline, type Project } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import lightUp from '../../../scripts/uc-map-001.script.json';
import byValue from '../../../scripts/uc-map-011.script.json';
import { PATH_UNITS } from '../tilt/tilted-path';
import { Stage } from '../Stage';

const story = (regions: string[], steps: object[], markers: object[] = [], background?: string): Project =>
  compileScript({
    id: 'tilted',
    ...(background ? { theme: { palette: {}, background } } : {}),
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions, ...(markers.length ? { markers } : {}) } }],
    start: { show: ['europe'], line: 'Europe.' },
    scenes: [{ title: 'One', steps }],
  });
const light = (...on: string[]) => ({ verb: 'highlight', on, line: 'Lit.' });
const tilt = (to = 45) => ({ verb: 'tilt', map: 'europe', to, line: 'Closer.' });

/** France, then Germany lit, Spain quiet; then the map tips back. */
const LIT = story(['FR', 'DE', 'ES'], [light('europe-fr'), light('europe-de'), tilt()]);
const VALUES = compileScript({ ...byValue, scenes: [...byValue.scenes, { title: 'Closer', steps: [tilt()] }] });

const FRAME_BOX = `viewBox="0 0 ${1920 * PATH_UNITS} ${1080 * PATH_UNITS}"`;
const stage = (project: Project, timeSeconds: number): string => renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));
const partOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`)) ?? expect.fail(`no "${id}"`);
const layerOf = (html: string, id: string): number => Number(/z-index:(-?\d+)/.exec(partOf(html, id))?.[1]);
const inkOf = (html: string, id: string): string | undefined => /[;"]color:(#[0-9a-f]{6})/.exec(partOf(html, id))?.[1];
const firstFill = (part: string): string | undefined => /fill="(#[0-9a-f]{6})"/.exec(part)?.[1];

/** A moment of the last move of a story, by its share of the time. */
function during(project: Project, share: number): string {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1) ?? expect.fail('no move');
  return stage(project, move.startSeconds + move.durationSeconds * share);
}

/** The regions a tilted map draws, from the lowest to the highest, with their colours. */
const tiltedRegions = (html: string): Array<[string, string]> => [...partOf(html, 'europe').matchAll(/<g data-region="(\w+)"><path d="[^"]*" fill="(#[0-9a-f]{6})"/g)].map(([, code, fill]) => [code!, fill!]);

/** The same on a flat map, where each region lies in an article of its own. */
function flatRegions(html: string, codes: readonly string[]): Array<[string, string]> {
  const layers = codes.map((code) => ({ code, id: `europe-${code.toLowerCase()}` })).sort((one, other) => layerOf(html, one.id) - layerOf(html, other.id));
  return layers.map(({ code, id }) => [code, firstFill(partOf(html, id))!]);
}

beforeAll(async () => {
  await Promise.all([loadOutlines('western-europe'), loadOutlines('western-europe', 'fine')]);
});

describe('a map that tips back', () => {
  it.each([
    ['lit countries', LIT, ['FR', 'DE', 'ES']],
    ['colours by value', VALUES, ['IE', 'PT', 'DE', 'FR', 'CH']],
  ])('hardly begun, has the colours of the flat map in the same order: %s', (_, project, codes) => {
    const [flat, tipped] = [during(project, 0), during(project, 0.02)];
    expect(flat).not.toContain(FRAME_BOX);
    expect(tipped).toContain(FRAME_BOX);
    expect(firstFill(partOf(tipped, 'europe'))).toBe(firstFill(partOf(flat, 'europe')));
    const drawn = tiltedRegions(tipped);
    for (const each of flatRegions(flat, codes)) expect(drawn).toContainEqual(each);
    const levels = drawn.map(([code]) => layerOf(flat, `europe-${code.toLowerCase()}`));
    expect(levels).toEqual([...levels].sort((one, other) => one - other));
  });

  it('is drawn once, in a layer as large as the frame, and its regions with it', () => {
    const html = during(LIT, 0.5);
    expect(partOf(html, 'europe')).toMatch(/left:0(px)?;top:0(px)?;width:1920px;height:1080px/);
    for (const code of ['fr', 'de', 'es']) expect(partOf(html, `europe-${code}`)).not.toContain('<path');
  });

  it('has the names in front of it and of its countries', () => {
    const html = during(LIT, 1 - 1e-6);
    for (const name of ['europe-de-name', 'europe-fr-name']) {
      for (const id of ['europe', 'europe-de', 'europe-fr']) expect(layerOf(html, name)).toBeGreaterThan(layerOf(html, id));
    }
  });

  it('keeps the hatch of a country without data, with lines that lie on the map', () => {
    expect(partOf(during(VALUES, 0.5), 'europe')).toMatch(/patternTransform="translate\([^"]*scale\(/);
    expect(partOf(during(LIT, 0.5), 'europe')).not.toContain('<pattern');
  });

  it('turns the name of a country that gets too flat for it dark on a light stage, without a jump', () => {
    const project = story(['AT'], [light('europe-at'), tilt()], [], '#ffffff');
    const inks = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1 - 1e-6].map((share) => inkOf(during(project, share), 'europe-at-name'));
    expect([inks[0], inks.at(-1)]).toEqual(['#ffffff', '#0f172a']);
    expect(new Set(inks).size).toBeGreaterThan(4);
  });

  it('writes the name of an office dark where it covers the land behind its country, once the map is tilted', () => {
    const zurich = { name: 'Zurich', lon: 8.5417, lat: 47.3769, country: 'CH' };
    const frankfurt = { name: 'Frankfurt am Main', lon: 8.6821, lat: 50.1109, country: 'DE' };
    const into = (angle: object) => story(['DE', 'CH'], [{ verb: 'mark', markers: ['europe'], line: 'Zurich.' }, { verb: 'zoom', into: 'europe-ch', line: 'Switzerland.', ...angle }], [zurich, frankfurt], '#ffffff');
    expect(inkOf(during(into({ tilt: 50 }), 1 - 1e-6), 'europe-zurich-name')).toBe('#0f172a');
    expect(inkOf(during(into({}), 1 - 1e-6), 'europe-zurich-name')).toBe('#ffffff');
  });
});

describe('a story without a tilt', () => {
  it('has no map drawn over the whole frame', () => {
    const project = compileScript(lightUp);
    const end = projectDuration(project);
    for (const share of [0, 0.3, 0.6, 1]) expect(stage(project, end * share)).not.toContain(FRAME_BOX);
  });
});
