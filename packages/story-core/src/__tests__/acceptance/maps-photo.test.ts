import { describe, expect, it } from 'vitest';
import { compileScript, photoBox, regionInk, regionLabelsFit, regionPaint, stateAt, type InlineMapRegion } from '../../index';
import type { Project } from '../../types';
import type { Box } from '../../verbs/arrange';
import type { VerbStep } from '../../verbs/script';
import { europe, light } from '../map-helpers';
import { compile } from '../place-helpers';
import { DEMO_SCRIPTS, demo, stepsOf } from './demo-scripts';
import { FRAME_SECONDS, WHOLE_FRAME, allStills, country, highlightOf, isInside, isLit, isOnCountry, looksOf, moments, movesOf, onFrame, opacityOf, quietCodes, regionsOf, shareOfView, stateOf, stillAfter, wayInto, wholeStory } from './maps-helpers';

const CH = country('CH');

/** The place of the picture on the frame, for the country as it lies there. */
const pictureAt = (project: Project, seconds: number, box: Box = onFrame(stateAt(project, seconds), CH.id)): Box => photoBox(box, seconds);
const way = (from: Box, to: Box): number => Math.hypot(to.x - from.x, to.y - from.y);

describe('UC-MAP-008: a photo inside the country', () => {
  const project = demo('uc-map-008');
  const [OPENING, TIPPED, RISEN, CLOSE, BACK] = ['These are our markets', 'One of them is special', 'It lies right in the middle', 'Let me take you to Switzerland', 'back to all our markets'];
  const still = stillAfter(project, CLOSE);
  const zoom = stepsOf('uc-map-008').find(({ verb }) => verb === 'zoom')!;
  const [, , zoomIn, zoomOut] = movesOf(project);
  /** The moments of the still after the zoom. */
  const hold = moments(zoomIn!.startSeconds + zoomIn!.durationSeconds, zoomOut!.startSeconds);

  it('AC-MAP-008-1 Switzerland is quiet until "It lies right in the middle", then raised on the tilted map with the photo of the script, and all others are quiet', () => {
    const all = regionsOf(project).map(({ code }) => code).sort();
    for (const line of [OPENING, TIPPED]) expect(quietCodes(project, stillAfter(project, line))).toEqual(all);
    const risen = stillAfter(project, RISEN);
    for (const each of [risen, still]) expect([isLit(each, CH.id), stateOf(each, CH.id).raise, stateOf(each, 'europe').tilt]).toEqual([true, 18, 45]);
    expect(quietCodes(project, risen)).toEqual(all.filter((code) => code !== 'CH'));
    const { regions } = DEMO_SCRIPTS['uc-map-008'].elements[0].content;
    const photo = regions.flatMap((region) => (typeof region === 'object' && region.code === 'CH' ? [region.photo] : []));
    expect([regionPaint(project, CH.id).photo]).toEqual(photo);
    expect(photo).toEqual(['alps.jpg']);
    expect(quietCodes(project, still)).toEqual(all.filter((code) => code !== 'CH'));
  });

  it('AC-MAP-008-2 while the country rises, the strength of the photo only grows, from 0 to 1, and it stays there while the camera moves in', () => {
    const strengths = wayInto(project, RISEN).map(({ frame }) => highlightOf(frame, CH.id));
    expect([strengths[0], strengths.at(-1)]).toEqual([0, 1]);
    strengths.slice(1).forEach((strength, index) => expect(strength).toBeGreaterThanOrEqual(strengths[index]!));
    expect(strengths.filter((strength) => strength > 0.05 && strength < 0.95).length).toBeGreaterThan(5);
    expect(new Set(wayInto(project, CLOSE).map(({ frame }) => highlightOf(frame, CH.id)))).toEqual(new Set([1]));
  });

  it('AC-MAP-008-3 then Switzerland takes 0.45 to 0.55 of the view, and no name shows at any moment', () => {
    expect(shareOfView(still, CH.id)).toBeGreaterThanOrEqual(0.45);
    expect(shareOfView(still, CH.id)).toBeLessThanOrEqual(0.55);
    for (const seconds of wholeStory(project)) expect(stateAt(project, seconds).elements.filter(({ elementId, opacity, visible }) => elementId === CH.name && visible && opacity > 0)).toEqual([]);
  });

  it('AC-MAP-008-4 at every moment the picture covers the whole box of the country', () => {
    for (const seconds of wholeStory(project)) {
      const box = onFrame(stateAt(project, seconds), CH.id);
      expect(isInside(box, pictureAt(project, seconds, box)), `at ${seconds} s`).toBe(true);
    }
  });

  it('AC-MAP-008-5 in the still after the zoom the picture moves 3 to 12 px in every second, and nothing else moves', () => {
    const box = onFrame(still, CH.id);
    for (const seconds of hold.filter((each) => each + 1 <= hold.at(-1)!)) {
      const moved = way(pictureAt(project, seconds, box), pictureAt(project, seconds + 1, box));
      expect(moved, `at ${seconds} s`).toBeGreaterThanOrEqual(3);
      expect(moved, `at ${seconds} s`).toBeLessThanOrEqual(12);
    }
    const looks = looksOf(still);
    for (const seconds of hold.filter((_, index) => index % 10 === 0).slice(1, -1)) expect(looksOf(stateAt(project, seconds))).toEqual(looks);
  });

  it('AC-MAP-008-6 the same time gives the same place in any order of asking, and from one sixtieth of a second to the next it differs by less than 0.5 px', () => {
    const times = wholeStory(project);
    const places = new Map(times.map((seconds) => [seconds, pictureAt(project, seconds)]));
    for (const seconds of [...times].reverse().filter((_, index) => index % 7 === 0)) expect(pictureAt(project, seconds)).toEqual(places.get(seconds));
    // The drift alone, without the way of the camera: on the country where it is largest.
    const box = onFrame(still, CH.id);
    for (const seconds of times) expect(way(photoBox(box, seconds), photoBox(box, seconds + FRAME_SECONDS)), `at ${seconds} s`).toBeLessThan(0.5);
  });

  it('AC-MAP-008-7 after "back to all our markets" the picture equals the one before the camera moved in', () => {
    const after = stillAfter(project, BACK);
    expect(looksOf(after)).toEqual(looksOf(stillAfter(project, RISEN)));
  });

  const story = (steps: VerbStep[], region: InlineMapRegion): Project =>
    compile([europe([region, 'FR', 'DE']), { id: 'cantons', content: { kind: 'map', map: 'ch/cantons', regions: ['ZH', 'BE'] } }].slice(0, JSON.stringify(steps).includes('"cantons"') ? 2 : 1) as Parameters<typeof compile>[0], steps, { show: ['europe'], line: 'Here is Europe.' }).project;
  const corner: VerbStep = { verb: 'decompose', from: 'europe', keep: [CH.id], into: 'corner', line: 'In detail.' };
  const tilt: VerbStep = { verb: 'tilt', map: 'europe', line: 'A closer look.' };

  it.each<[string, VerbStep[]]>([
    ['in the corner', [light(CH.id), corner]],
    ['then the next country', [light(CH.id), corner, { verb: 'swap', out: CH.id, in: 'europe-fr', line: 'France instead.' }]],
    ['on the tilted map', [light(CH.id), tilt]],
    ['raised', [tilt, light(CH.id, { raise: 'even' })]],
    ['opened into the cantons', [zoom, { verb: 'open', region: CH.id, into: 'cantons', line: 'Canton by canton.' }]],
  ])('AC-MAP-008-8 %s: every still and every move is as without the photo', (_, steps) => {
    const [own, plain] = [story(steps, { code: 'CH', photo: 'alps.jpg' }), story(steps, { code: 'CH' })];
    expect([regionPaint(own, CH.id).photo, regionPaint(plain, CH.id).photo]).toEqual(['alps.jpg', undefined]);
    expect(allStills(own)).toEqual(allStills(plain));
    expect(movesOf(own)).toEqual(movesOf(plain));
    for (const { startSeconds, durationSeconds } of movesOf(own)) {
      for (let part = 0; part <= 60; part += 1) {
        const seconds = startSeconds + (durationSeconds * part) / 60;
        expect(stateAt(own, seconds), `at ${seconds} s`).toEqual(stateAt(plain, seconds));
      }
    }
  });

  it.each([
    ['an address', { photo: 'https://example.com/alps.jpg' }, 'must be the name of a file in the photos folder'],
    ['a folder', { photo: 'holidays/alps.jpg' }, 'must be the name of a file in the photos folder'],
    ['another ending', { photo: 'alps.svg' }, 'must be the name of a file in the photos folder'],
    ['a value beside it', { photo: 'alps.jpg', value: 41 }, 'the photo would hide the colour that stands for the value'],
  ])('AC-MAP-008-9 %s is refused, with a reason', (_, content, reason) => {
    const { regions, ...map } = DEMO_SCRIPTS['uc-map-008'].elements[0].content;
    const changed = regions.map((region) => (typeof region === 'object' ? { code: region.code, ...content } : region));
    expect(() => compileScript({ ...DEMO_SCRIPTS['uc-map-008'], elements: [{ id: 'europe', content: { ...map, regions: changed } }] } as Parameters<typeof compileScript>[0])).toThrow(reason);
  });

  // How the player draws both: `photo-stage.test.ts` in `apps/story`.
  it('AC-MAP-008-10 with a name, it is on the country after the zoom, and dark beside it in a corner on a light stage', () => {
    const bright: Project = { ...project, theme: { palette: {}, background: '#f8fafc' } };
    const zoomed = WHOLE_FRAME.width / still.camera.width;
    expect(regionLabelsFit(bright, CH.id, zoomed, true)).toBe(true);
    const { label: _, ...named } = zoom as VerbStep & { label?: string };
    const own = story([named as VerbStep], { code: 'CH', photo: 'alps.jpg' });
    const close = stillAfter(own, CLOSE);
    expect([opacityOf(close, CH.name), isOnCountry(own, close, CH.id)]).toEqual([1, true]);
    // `fits` 0: the name is not on the land.
    expect(regionInk(bright, CH.id, 1, 0)).toEqual({ color: '#0f172a', edge: 1, shade: 0 });
  });
});
