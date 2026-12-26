import { createHash } from 'node:crypto';
import { compileScript, projectDuration, resolveTimeline, type Project } from '@visual-flow/story-core';
import { loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import lightUp from '../../../scripts/uc-map-001.script.json';
import byValue from '../../../scripts/uc-map-011.script.json';
import { PATH_UNITS } from '../tilt/tilted-path';
import { Stage } from '../Stage';
import { outlineDetail } from '../use-map-outlines';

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
    expect(inkOf(during(into({ raise: 'none' }), 1 - 1e-6), 'europe-zurich-name')).toBe('#ffffff');
  });
});

describe('a country that leaves a tilted map and comes back', () => {
  const away = { verb: 'decompose', from: 'europe', keep: ['europe-de'], into: 'corner', line: 'Germany.' };
  const gone = story(['DE'], [tilt(), away]);
  const back = story(['DE'], [tilt(), away, { verb: 'recompose', into: 'europe', line: 'Back.' }]);
  /** The outline of a country by itself, as its points on the frame. */
  const pointsOf = (html: string): Array<[number, number]> => {
    const path = /<path d="([^"]+)"/.exec(partOf(html, 'europe-de'))?.[1] ?? expect.fail('no outline');
    return [...path.matchAll(/(-?\d+) (-?\d+)/g)].map(([, x, y]) => [Number(x) / PATH_UNITS, Number(y) / PATH_UNITS]);
  };
  const shapeOf = (html: string): number => {
    const points = pointsOf(html);
    const [across, down] = [points.map(([x]) => x), points.map(([, y]) => y)];
    return (Math.max(...across) - Math.min(...across)) / (Math.max(...down) - Math.min(...down));
  };

  it('begins where it lies on the map, and is drawn by itself only', () => {
    const [onMap, leaving] = [during(story(['DE'], [tilt()]), 1 - 1e-6), during(gone, 0)];
    const lying = /<g data-region="DE"><path d="([^"]+)"/.exec(partOf(onMap, 'europe'))?.[1];
    expect(/<path d="([^"]+)"/.exec(partOf(leaving, 'europe-de'))?.[1]).toBe(lying);
    expect(partOf(leaving, 'europe')).not.toContain('<g data-region="DE"');
  });

  it('straightens up on its way, and lies down on the way back', () => {
    const shares = [0, 0.2, 0.4, 0.6, 0.8];
    const [there, home] = [gone, back].map((project) => shares.map((share) => shapeOf(during(project, share || 0.02))));
    for (const [index, shape] of there!.slice(1).entries()) expect(shape).toBeLessThan(there![index]! + 1e-3);
    expect(there!.at(-1)!).toBeLessThan(there![0]! * 0.85);
    expect(home!.at(-1)!).toBeGreaterThan(home![0]! * 1.1);
  });

  it('stands in the corner as any region there, with outlines of the same level', () => {
    const outlines = outlinesOf('western-europe', outlineDetail(gone, 'western-europe'))!;
    const html = stage(gone, projectDuration(gone) - 0.001);
    expect(partOf(html, 'europe-de')).not.toContain(FRAME_BOX);
    expect(partOf(html, 'europe-de')).toContain(outlines.regions.DE);
  });
});

describe('countries that stand raised', () => {
  const raise = (...on: string[]) => ({ ...light(...on), raise: 'even' });
  const up = story(['FR', 'DE', 'ES'], [tilt(), raise('europe-de', 'europe-fr')]);
  const away = { verb: 'decompose', from: 'europe', keep: ['europe-de'], into: 'corner', line: 'Germany.' };
  const order = (html: string): string[] => [...partOf(html, 'europe').matchAll(/data-(region|side|shadow)="(\w*)"/g)].map(([, kind, code]) => `${kind} ${code}`).filter((part) => /shadow|side|FR|DE|ES/.test(part));

  it('lie over the flat ones: a shadow, then the sides, then the tops', () => {
    expect(order(during(up, 1 - 1e-6))).toEqual(['region ES', 'shadow ', 'side DE', 'side FR', 'region DE', 'region FR']);
  });

  it('have no sides as long as they lie on the map', () => {
    expect(order(during(up, 0)).filter((part) => !part.startsWith('region'))).toEqual([]);
  });

  it('keep their sides when they leave, and lose them on the way', () => {
    const leaving = story(['DE'], [tilt(), raise('europe-de'), away]);
    const onMap = partOf(during(story(['DE'], [tilt(), raise('europe-de')]), 1 - 1e-6), 'europe');
    const sideOf = (html: string): string | undefined => /data-side="\w*" d="([^"]+)"/.exec(html)?.[1];
    expect(sideOf(partOf(during(leaving, 0), 'europe-de'))).toBe(sideOf(onMap));
    expect(sideOf(partOf(during(leaving, 0.4), 'europe-de'))).toBeDefined();
    expect(sideOf(partOf(during(leaving, 1 - 1e-6), 'europe-de'))).toBeUndefined();
  });

  it('are not worked out, nor is their map, when it no longer shows', () => {
    const leaving = story(['DE'], [tilt(), raise('europe-de'), away]);
    expect(partOf(during(leaving, 0.2), 'europe')).toContain('<path');
    const gone = partOf(during(leaving, 0.8), 'europe');
    expect(gone).toContain('opacity:0;');
    expect(gone).not.toContain('<path');
  });
});

/** The markup without what the stage has around the picture since the speaker layouts (RS P2.2, P2.3): the shape of the story, and the box of the viewport. */
const asBefore = (html: string): string =>
  html
    .replace(/--stage-[a-z]+:[^;"]*;/g, '')
    .replace(/<div class="stage-viewport"[^>]*>/, '')
    .replace(/<\/div>$/, '');

describe('a story without a tilt', () => {
  it('has no map drawn over the whole frame', () => {
    const project = compileScript(lightUp);
    const end = projectDuration(project);
    for (const share of [0, 0.3, 0.6, 1]) expect(stage(project, end * share)).not.toContain(FRAME_BOX);
  });

  it.each([
    ['uc-map-001', lightUp, 'f4731c8788fc5fbb'],
    // Raised card paper (GR.2) changed its legend card. The stage's own font (TM P1.2) changed both: it is on the stage's root.
    // The drift check's marks (`data-text-kind`, TM P4.3) changed both: an attribute on each text's span, nothing drawn differs.
    ['uc-map-011', byValue, '3fe65cf9b9680568'],
  ])('is drawn as before there were tilted maps: %s', (_, script, hash) => {
    const project = compileScript(script);
    const end = projectDuration(project);
    const markup = [0, 0.2, 0.3, 0.6, 1].map((share) => asBefore(stage(project, end * share))).join('');
    // The markup before MP4. Change the hash only when flat maps are meant to look different.
    expect(createHash('sha256').update(markup).digest('hex').slice(0, 16)).toBe(hash);
  });
});
