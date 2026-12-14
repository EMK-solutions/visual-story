import { DEFAULT_PALETTE, MAP_COLORS, PHOTO, compileScript, photoBox, regionFill, resolveTimeline, wallColor, type Project } from '@visual-flow/story-core';
import { loadOutlines } from '@visual-flow/story-maps';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { arePhotosLoading, requestPhotos } from '../photos';
import { PATH_UNITS } from '../tilt/tilted-path';
import { Stage } from '../Stage';
import { fakeImages } from './photo-helpers';

const LAND = MAP_COLORS.dark.land;
const [READY, MISSING] = ['alps.jpg', 'missing.jpg'];

const story = (steps: object[], photo: string | null = READY, background?: string): Project =>
  compileScript({
    id: 'photo',
    ...(background ? { theme: { palette: {}, background } } : {}),
    elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'CH', tone: 'accent', ...(photo ? { photo } : {}) }, 'DE', 'FR'] } }],
    start: { show: ['europe'], line: 'Europe.' },
    scenes: [{ title: 'One', steps }],
  });
const light = (rest: object = {}) => ({ verb: 'highlight', on: ['europe-ch'], line: 'Switzerland.', ...rest });
const zoom = { verb: 'zoom', into: 'europe-ch', raise: 'none', line: 'Closer.' };
const tilt = { verb: 'tilt', map: 'europe', to: 45, line: 'Tipped.' };
const corner = { verb: 'decompose', from: 'europe', keep: ['europe-ch'], into: 'corner', line: 'In detail.' };

const draw = (project: Project, timeSeconds: number): string => renderToStaticMarkup(createElement(Stage, { project, timeSeconds }));
/** A moment of the last move of a story, by its share of the time. 1: its end. */
function timeIn(project: Project, share: number): number {
  const move = resolveTimeline(project).segments.filter(({ kind }) => kind === 'transition').at(-1) ?? expect.fail('no move');
  return move.startSeconds + move.durationSeconds * Math.min(share, 1 - 1e-6);
}
const during = (project: Project, share: number): string => draw(project, timeIn(project, share));
const partOf = (html: string, id: string): string => html.split('<article ').find((part) => part.includes(`data-element-id="${id}"`)) ?? expect.fail(`no "${id}"`);
const numberIn = (text: string, pattern: RegExp): number => Number(pattern.exec(text)?.[1] ?? expect.fail(`no ${pattern}`));
/** Where the picture lies, in the units of its SVG. */
const pictureIn = (html: string) => {
  const image = /<image [^>]*>/.exec(html)?.[0] ?? expect.fail('no picture');
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) => numberIn(image, new RegExp(` ${name}="(-?[\\d.]+)"`))) as [number, number, number, number];
  return { x, y, width, height };
};

beforeAll(async () => {
  fakeImages();
  requestPhotos([READY, MISSING], () => {});
  await vi.waitFor(() => expect(arePhotosLoading([READY, MISSING])).toBe(false));
  await Promise.all([loadOutlines('western-europe'), loadOutlines('western-europe', 'fine')]);
});

describe('a country with a photo', () => {
  it('is quiet land until it is lit, and draws no picture', () => {
    const [own, plain] = [story([light()]), story([light()], null)].map((project) => draw(project, 0));
    expect(own).toBe(plain);
  });

  it.each([
    ['on the flat map', [light()]],
    ['close up', [zoom]],
    ['on its way to a corner', [light(), corner]],
  ])('has the quiet land, then the picture, then the border: %s', (_, steps) => {
    const part = partOf(during(story(steps), 1), 'europe-ch');
    const order = [...part.matchAll(/<path[^>]* fill="(#[0-9a-f]{6}|none)"|(<image )/g)].map(([, fill, picture]) => (picture ? 'picture' : fill));
    expect(order).toEqual([LAND, 'picture', 'none']);
    expect(part).toMatch(/<image href="\/photos\/alps\.jpg"[^>]*preserveAspectRatio="xMidYMid slice"/);
    expect(part).toMatch(/<clipPath id="([^"]+)"><path d="([^"]+)" clip-rule="evenodd"><\/path><\/clipPath><g clip-path="url\(#\1\)">/);
    expect(/<clipPath[^>]*><path d="([^"]+)"/.exec(part)?.[1]).toBe(/<path d="([^"]+)"/.exec(part)?.[1]);
  });

  it('shows the picture as strongly as the country is lit, and never its colour', () => {
    const project = story([light()]);
    const half = partOf(during(project, 0.5), 'europe-ch');
    const strength = numberIn(half, /<g data-photo="alps.jpg" opacity="([\d.]+)"/);
    expect(strength).toBeCloseTo(0.5, 1);
    expect(numberIn(partOf(during(project, 1), 'europe-ch'), /<g data-photo="alps.jpg" opacity="([\d.]+)"/)).toBeCloseTo(1);
    for (const share of [0.1, 0.5, 0.9]) expect(during(project, share)).not.toContain(regionFill(DEFAULT_PALETTE.accent, 1, 0, LAND).color);
  });

  it('goes by the time of the story', () => {
    const project = story([light()]);
    const end = timeIn(project, 1);
    const box = { x: 0, y: 0, width: 1, height: 1 };
    const [one, later] = [end, end + 1].map((time) => pictureIn(draw(project, time)));
    const width = one!.width / photoBox(box, 0).width;
    expect((later!.x - one!.x) / width).toBeCloseTo(photoBox(box, end + 1).x - photoBox(box, end).x, 6);
  });

  it('looks like one without a photo when the file is missing', () => {
    for (const steps of [[light()], [zoom], [light(), tilt], [light(), corner]]) {
      const [own, plain] = [story(steps, MISSING), story(steps, null)];
      for (const share of [0.5, 1]) expect(during(own, share)).toBe(during(plain, share));
    }
  });
});

describe('a photo on a tilted map', () => {
  const tipped = story([light(), tilt]);

  it('lies where it lay on the flat map when the tilt starts', () => {
    const [flat, seen] = [during(tipped, 0), during(tipped, 0.001)].map(pictureIn);
    // A view of the whole map: one map unit is one pixel.
    for (const side of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(seen![side] / PATH_UNITS - flat![side])).toBeLessThan(0.5);
  });

  it('lies between the land and the border, upright', () => {
    const part = partOf(during(tipped, 1), 'europe');
    expect(part).toMatch(new RegExp(`<g data-region="CH"><path d="[^"]*" fill="${LAND}" fill-rule="evenodd"></path><g data-photo="alps.jpg"[^>]*>.*?</g></g><path data-borders=""`));
    expect(part).not.toMatch(/<image[^>]*transform/);
  });

  it('lies on the top of a raised country and darker on its sides, with nothing of its tone', () => {
    const raised = partOf(during(story([tilt, light({ raise: 'even' })]), 1), 'europe');
    const side = new RegExp(`data-side="CH" d="[^"]*" fill="${wallColor(LAND, 'dark')}"`);
    expect(raised).toMatch(side);
    const sideAt = raised.search(side);
    const topAt = raised.indexOf('data-region="CH"');
    const [onSide, onTop] = [raised.slice(sideAt, topAt), raised.slice(topAt)];
    for (const each of [onSide, onTop]) expect(each).toContain('data-photo="alps.jpg"');
    expect([onSide, onTop].map((each) => numberIn(each, /<rect [^>]* opacity="([\d.]+)"/))).toEqual([PHOTO.sideVeil, PHOTO.veil]);
    expect(raised).not.toContain(wallColor(DEFAULT_PALETTE.accent, 'dark'));
    expect(pictureIn(onTop).y).toBeLessThan(pictureIn(onSide).y - 10 * PATH_UNITS);
  });

  it('goes with a country that leaves the map, without a jump', () => {
    const away = story([light({ raise: 'none' }), tilt, corner]);
    const [onMap, leaving] = [during(tipped, 1), during(away, 0)].map((html) => pictureIn(html));
    // The two stories are at different times, so only the sizes are compared.
    expect(Math.abs(onMap!.width - leaving!.width)).toBeLessThan(PATH_UNITS);
    expect(partOf(during(away, 0.4), 'europe-ch')).toMatch(/<image .*<path data-borders=""/);
  });
});

describe('a name on a photo', () => {
  const edgeOf = (html: string, name = 'europe-ch-name'): string | undefined => /text-shadow:([^;"]*)/.exec(partOf(html, name))?.[1];
  const inkOf = (html: string): string | undefined => /[;"]color:(#[0-9a-f]{6})/.exec(partOf(html, 'europe-ch-name'))?.[1];

  it('stands on a plate in the colour of the stage, with the ink of the stage and no edge', () => {
    const closeUp = [undefined, '#f8fafc'].map((background) => during(story([zoom], READY, background), 1));
    expect(closeUp.map(inkOf)).toEqual(['#f8fafc', DEFAULT_PALETTE.ink]);
    expect(closeUp.map((html) => /data-plate="" style="[^"]*in srgb, (#[0-9a-f]{6}) 82%/.exec(partOf(html, 'europe-ch-name'))?.[1])).toEqual(['#0b1220', '#f8fafc']);
    expect(closeUp.map((html) => edgeOf(html))).toEqual([undefined, undefined]);
  });

  it('has no plate on a country whose photo is missing', () => {
    expect(partOf(during(story([zoom], MISSING), 1), 'europe-ch-name')).not.toContain('data-plate');
  });

  it('is dark with a light edge beside its country in a corner', () => {
    const html = during(story([zoom, corner], READY, '#f8fafc'), 1);
    expect(inkOf(html)).toBe('#0f172a');
    expect(partOf(html, 'europe-ch-name')).not.toContain('data-plate');
    expect(edgeOf(html)).toContain('rgba(248, 250, 252, 1)');
  });

  it('has no edge on a country without a photo, as before', () => {
    expect(edgeOf(during(story([{ ...zoom, into: 'europe-de' }], READY, '#f8fafc'), 1), 'europe-de-name')).toBeUndefined();
  });
});
