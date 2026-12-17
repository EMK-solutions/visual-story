import { describe, expect, it } from 'vitest';
import { PHOTO, PHOTO_FILE, compileScript, photoBox, regionPaint, validateProject } from '../index';
import type { Project } from '../types';
import { light, mapStory } from './map-helpers';

const SWITZERLAND = { x: 900, y: 600, width: 147, height: 93 };
/** Over two rounds. */
const TIMES = Array.from({ length: 200 }, (_, index) => (index * PHOTO.round) / 100);
const edges = ({ x, y, width, height }: typeof SWITZERLAND) => ({ left: x, right: x + width, top: y, bottom: y + height });

describe('the place of a photo in its country', () => {
  it.each([SWITZERLAND, { x: -50, y: 0, width: 3, height: 400 }, { x: 0, y: -700, width: 1500, height: 8 }])('covers the whole box at every time, $width × $height', (box) => {
    const country = edges(box);
    for (const time of TIMES) {
      const picture = edges(photoBox(box, time));
      expect(picture.left).toBeLessThan(country.left);
      expect(picture.right).toBeGreaterThan(country.right);
      expect(picture.top).toBeLessThan(country.top);
      expect(picture.bottom).toBeGreaterThan(country.bottom);
    }
    expect(PHOTO.drift).toBeLessThan(PHOTO.room);
  });

  it('goes round: the same place after a whole round, the other side after half of one', () => {
    const [start, half, whole] = [0, PHOTO.round / 2, PHOTO.round].map((time) => photoBox(SWITZERLAND, time));
    expect(whole!.x).toBeCloseTo(start!.x, 9);
    expect(whole!.y).toBeCloseTo(start!.y, 9);
    expect(start!.x - half!.x).toBeCloseTo(2 * PHOTO.drift * SWITZERLAND.width, 9);
  });

  it('keeps its size, and goes equally far in every picture, without a stop', () => {
    const boxes = TIMES.map((time) => photoBox(SWITZERLAND, time));
    expect(new Set(boxes.map(({ width, height }) => `${width} ${height}`)).size).toBe(1);
    // In shares of the box, as it goes round on a circle there.
    const way = (time: number) => {
      const [one, next] = [time, time + 1 / 60].map((at) => photoBox({ x: 0, y: 0, width: 1, height: 1 }, at));
      return { x: next!.x - one!.x, y: next!.y - one!.y };
    };
    const steps = TIMES.map((time) => Math.hypot(way(time).x, way(time).y));
    const expected = (2 * Math.PI * PHOTO.drift) / PHOTO.round / 60;
    for (const step of steps) expect(step / expected).toBeCloseTo(1, 3);
    // It never turns back, either: the next picture goes the same way.
    for (const time of TIMES) {
      const [one, next] = [way(time - 1 / 60), way(time)];
      expect(Math.hypot(next.x - one.x, next.y - one.y) / expected).toBeLessThan(0.01);
    }
  });

  it('scales and moves with its country, so it is the same on screen however its box is measured', () => {
    const [own, large] = [photoBox(SWITZERLAND, 7), photoBox({ x: 10, y: 20, width: 1470, height: 930 }, 7)];
    expect((large.x - 10) / 10).toBeCloseTo(own.x - 900, 9);
    expect((large.y - 20) / 10).toBeCloseTo(own.y - 600, 9);
    expect(large.width / own.width).toBeCloseTo(10, 9);
  });
});

const BAD = ['https://x.org/a.jpg', '//x.org/a.jpg', '../a.jpg', 'a/b.jpg', '/a.jpg', 'a\\b.jpg', 'a.svg', 'a.png', 'A.jpg', '.jpg', '-a.jpg', 'a.jpg?x', 'a.jpg\n', 'data:image/jpeg,x', ''];
const script = (photo: string) => ({
  id: 'test',
  elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: ['FR', { code: 'CH', photo }] } }],
  start: { show: ['europe'], line: 'Here is Europe.' },
  scenes: [{ title: 'Only', steps: [] }],
});

describe('the name of a photo', () => {
  it.each(['alps.jpg', 'my-photo-2.webp', '7.jpg'])('is a file in the photos folder: %s', (photo) => {
    expect(PHOTO_FILE.test(photo)).toBe(true);
    const project = compileScript(script(photo) as Parameters<typeof compileScript>[0]);
    expect(validateProject(project).ok).toBe(true);
    expect(regionPaint(project, 'europe-ch').photo).toBe(photo);
    expect(regionPaint(project, 'europe-fr')).not.toHaveProperty('photo');
  });

  it.each(BAD)('is nothing else, in a script and in a project: %j', (photo) => {
    expect(() => compileScript(script(photo) as Parameters<typeof compileScript>[0])).toThrow(/photo.*must be the name of a file in the photos folder, such as "alps\.jpg"/);
    const good = mapStory([], ['CH']).project;
    const project: Project = { ...good, story: { ...good.story, elements: good.story.elements.map((element) => (element.content.kind === 'map-region' ? { ...element, content: { ...element.content, photo } } : element)) } };
    const result = validateProject(project);
    expect(result.ok ? [] : result.issues).toEqual([expect.stringMatching(/story\.elements\.1\.content\.photo.*must be the name of a file in the photos folder/)]);
  });
});

describe('the paint of a country with a photo', () => {
  it('has the colour of its tone too, for the sides of a raised country and for a missing file', () => {
    const { project } = mapStory([light('europe-ch')], [{ code: 'CH', photo: 'alps.jpg', tone: 'positive' }, { code: 'FR', tone: 'positive' }]);
    const { color } = regionPaint(project, 'europe-fr');
    expect(regionPaint(project, 'europe-ch')).toEqual({ color, isNoData: false, photo: 'alps.jpg' });
  });
});
