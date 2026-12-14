import { compileScript, getFlag, getRegion, resolveTimeline, type Project } from '@visual-flow/story-core';
import { isOnRegion, loadOutlines, outlinesOf } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { Stage } from '../Stage';

const light = { verb: 'highlight', on: ['europe-fr'], line: 'France.' };
const zoom = { verb: 'zoom', into: 'europe-fr', raise: 'none', line: 'Closer.' };
const tilt = { verb: 'tilt', map: 'europe', to: 45, line: 'Tipped.' };
const rise = { verb: 'highlight', on: ['europe-fr'], raise: 'even', line: 'Up.' };
const corner = { verb: 'decompose', from: 'europe', keep: ['europe-fr'], into: 'corner', line: 'In detail.' };
const onMap = { verb: 'recompose', into: 'europe', line: 'Back.' };
const swap = { verb: 'swap', out: 'europe-fr', in: 'europe-de', line: 'Germany.' };

const story = (steps: object[], flag: true | 'close' = 'close', background?: string): Project =>
  compileScript({
    id: 'flag',
    ...(background ? { theme: { background, palette: {} } } : {}),
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'FR', flag }, { code: 'DE', flag }] } }],
    start: { show: ['europe'], line: 'Europe.' },
    scenes: [{ title: 'One', steps }],
  });

/** The picture at a share of the last move. */
function during(project: Project, share: number): string {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1)!;
  return renderToStaticMarkup(createElement(Stage, { project, timeSeconds: move.startSeconds + move.durationSeconds * Math.min(share, 1 - 1e-6) }));
}
const partOf = (html: string, id: string): string => html.split('<article ').find((each) => each.includes(`data-element-id="${id}"`))!;
const strengthIn = (part: string): number => Number(/<g data-flag="" opacity="([\d.]+)"/.exec(part)?.[1] ?? 0);
/** How much of the flag of a country shows. */
const flagAt = (project: Project, share: number, id = 'europe-fr'): number => strengthIn(partOf(during(project, share), id));
const plateAt = (project: Project, share: number): number => Number(/data-plate="" style="[^"]*in srgb, #[0-9a-f]{6} (\d+)%/.exec(partOf(during(project, share), 'europe-fr-name'))?.[1] ?? 0);
const SHARES = Array.from({ length: 21 }, (_, step) => step / 20);
const onlyGrows = (values: readonly number[]): boolean => values.every((value, index) => index === 0 || value >= values[index - 1]!);

beforeAll(async () => {
  await Promise.all(['western-europe', 'europe'].flatMap((map) => [loadOutlines(map), loadOutlines(map, 'fine')]));
});

describe('a flag from the start', () => {
  it('fills the quiet country in the first picture, and shows in every other one', () => {
    const start = renderToStaticMarkup(createElement(Stage, { project: story([light], true), timeSeconds: 0 }));
    expect(strengthIn(partOf(start, 'europe-fr'))).toBe(1);
    for (const steps of [[light], [light, zoom], [light, corner]]) expect(SHARES.map((share) => flagAt(story(steps, true), share))).toEqual(SHARES.map(() => expect.closeTo(1, 6)));
  });

  it('lies on the map when it tips back, and on the sides of a raised country', () => {
    expect(strengthIn(partOf(during(story([light, tilt], true), 1), 'europe'))).toBe(1);
    expect(partOf(during(story([tilt, rise], true), 1), 'europe')).toMatch(/data-side="FR"[^>]*><\/path><g data-flag=""/);
  });

  it('steps back with its map when the camera goes into another country', () => {
    expect(flagAt(story([{ ...zoom, others: 'fade' }], true), 1, 'europe-de')).toBeCloseTo(0.08, 2);
  });
});

describe('a flag that shows close up', () => {
  it.each([
    ['lit', [light]],
    ['in a camera move that changes nothing else', [light, { verb: 'zoom', into: 'europe-fr', others: 'keep', line: 'Closer.' }]],
  ])('does not show on the map: %s', (_, steps) => {
    expect(SHARES.map((share) => flagAt(story(steps), share))).toEqual(SHARES.map(() => 0));
  });

  it.each([
    ['in a zoom', [light, zoom]],
    ['in a zoom that tips the map', [light, { ...zoom, raise: undefined }]],
    ['from the map to the corner', [light, corner]],
    ['from the tilted map to the corner', [light, tilt, corner]],
  ])('takes the place of the colour on the way: %s', (_, steps) => {
    const ids = steps.some((step) => 'raise' in step && step.raise === undefined) ? 'europe' : 'europe-fr';
    const strengths = SHARES.map((share) => flagAt(story(steps), share, ids));
    expect([strengths[0], strengths.at(-1)]).toEqual([0, expect.closeTo(1, 2)]);
    expect(onlyGrows(strengths)).toBe(true);
    const halfway = strengths.filter((strength) => strength > 0.2 && strength < 0.8);
    expect(halfway.length).toBeGreaterThan(1);
  });

  it('stays on the way from a zoom into the corner', () => {
    expect(Math.min(...SHARES.map((share) => flagAt(story([zoom, corner]), share)))).toBeCloseTo(1, 6);
  });

  it('goes to the next country along with the camera', () => {
    const project = story([zoom, { ...zoom, into: 'europe-de' }]);
    const both = SHARES.map((share) => [flagAt(project, share), flagAt(project, share, 'europe-de')]);
    expect(both.at(-1)).toEqual([expect.closeTo(0, 1), expect.closeTo(1, 2)]);
    expect(onlyGrows(both.map(([, next]) => next!))).toBe(true);
  });

  it('goes on the way back to the map', () => {
    const project = story([light, corner, onMap]);
    expect([flagAt(project, 0), flagAt(project, 1)]).toEqual([expect.closeTo(1, 2), 0]);
  });

  it('is whole from the start on a country that takes the place of another one', () => {
    const project = story([light, corner, swap]);
    for (const share of [0.3, 0.6, 1]) expect(flagAt(project, share, 'europe-de')).toBe(1);
    expect(flagAt(project, 0.1)).toBe(1);
  });
});

describe('a name on a flag', () => {
  it('stands on a plate as long as it lies on the country, and on none in the corner', () => {
    expect(plateAt(story([light], true), 1)).toBe(82);
    const leaving = SHARES.map((share) => plateAt(story([light, corner], true), share));
    expect([leaving[0], leaving.at(-1)]).toEqual([82, 0]);
    expect(onlyGrows([...leaving].reverse())).toBe(true);
  });

  it('has the ink of the stage on a light one too', () => {
    const name = partOf(during(story([light], true, '#f8fafc'), 1), 'europe-fr-name');
    expect(name).toContain('color:#0f172a');
    expect(name).toContain('in srgb, #f8fafc 82%');
  });

  it('has no plate on a country in its colour', () => {
    expect(plateAt(story([light]), 1)).toBe(0);
  });
});

describe('the Swiss cross', () => {
  it.each(['western-europe', 'europe'])('stands in the middle from west to east, and lies on the country with every part of its arms: %s', (map) => {
    const { box } = getRegion(`${map}/CH`)!;
    const flag = getFlag(`${map}/CH`)!;
    const unit = Math.min(box.width / flag.width, box.height / flag.height);
    const [left, top] = [box.x + (box.width - flag.width * unit) / 2, box.y + (box.height - flag.height * unit) / 2];
    const arms = [...flag.shapes[0]!.path.matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)v([\d.]+)/g)].map((match) => match.slice(1).map(Number) as [number, number, number, number]);
    expect(arms).toHaveLength(2);
    for (const [x, , width] of arms) expect(left + (x + width / 2) * unit).toBeCloseTo(box.x + box.width / 2, 6);
    for (const detail of ['coarse', 'fine'] as const) {
      for (const [x, y, width, height] of arms) {
        const points = SHARES.flatMap((across) => SHARES.map((down) => ({ x: left + (x + across * width) * unit, y: top + (y + down * height) * unit })));
        expect(points.filter((point) => !isOnRegion(outlinesOf(map, detail)!, 'CH', point))).toEqual([]);
      }
    }
  });
});

describe('a map in one half of the view', () => {
  const half = (mapAt: 'left' | 'right'): string => {
    const project = compileScript({ id: 'half', elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR'] } }], start: { show: ['europe'], mapAt, line: 'Europe.' }, scenes: [{ title: 'One', steps: [light] }] });
    return partOf(during(project, 1), 'europe');
  };

  it.each([
    ['left', 'linear-gradient(to right, #000 73.75%, transparent 77.5%)'],
    ['right', 'linear-gradient(to right, transparent 22.5%, #000 26.25%)'],
  ] as const)('fades out at the middle of the view: %s', (mapAt, mask) => {
    expect(half(mapAt)).toContain(mask);
  });
});
