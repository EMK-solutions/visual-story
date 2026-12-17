import { describe, expect, it } from 'vitest';
import { getMap, projectLonLat } from '../../index';
import type { FrameState } from '../../types';
import { center } from '../../verbs/arrange';
import type { VerbStep } from '../../verbs/script';
import { CAPITALS } from '../map-helpers';
import { demo, stepsOf, variantOf } from './demo-scripts';
import {
  WHOLE_FRAME,
  allStills,
  country,
  isInside,
  isLit,
  isOnCountry,
  isQuiet,
  looksOf,
  onFrame,
  opacityOf,
  rowsOf,
  shareOfView,
  stillAfter,
  wayInto,
} from './maps-helpers';

describe('UC-MAP-006: from continent to country', () => {
  const project = demo('uc-map-006');
  const regionsOn = (map: string): string[] => project.story.elements.filter(({ parentId, content }) => parentId === map && content.kind === 'map-region').map(({ id }) => id);
  const [continents, countries] = [regionsOn('world'), regionsOn('europe')];
  /** Continents and countries with a name or a figure. */
  const labelled = (frame: FrameState): string[] => [...continents, ...countries].filter((id) => opacityOf(frame, `${id}-name`) > 0 || opacityOf(frame, `${id}-figure`) > 0).sort();
  const EU = 'world-eu';
  const [LIT, OPENED] = ['Most of our business is in Europe', 'these 13 countries'];
  const opened = stillAfter(project, OPENED);
  const opening = wayInto(project, OPENED);

  it('AC-MAP-006-1 the first still shows exactly six continents, all quiet and without names, and no Antarctica', () => {
    const first = allStills(project)[0]!;
    const world = getMap('world')!;
    expect(world.regions.map(({ name }) => name).sort()).toEqual(['Africa', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']);
    expect(continents.map((id) => id.slice(-2).toUpperCase()).sort()).toEqual(world.regions.map(({ code }) => code).sort());
    for (const id of continents) expect([id, opacityOf(first, id), isQuiet(first, id)]).toEqual([id, 1, true]);
    expect(labelled(first)).toEqual([]);
    expect(countries.filter((id) => opacityOf(first, id) > 0)).toEqual([]);
    // All land ends north of 60 degrees south.
    for (const { code, box } of world.regions) expect(box.y + box.height, code).toBeLessThan(projectLonLat(world, 0, -60).y);
  });

  it('AC-MAP-006-2 after "Most of our business is in Europe" Europe is lit with its name on it, and the other five are quiet', () => {
    const still = stillAfter(project, LIT);
    expect(continents.filter((id) => isLit(still, id))).toEqual([EU]);
    expect(continents.filter((id) => isQuiet(still, id))).toHaveLength(5);
    expect([labelled(still), opacityOf(still, `${EU}-name`)]).toEqual([[EU], 1]);
    expect(isOnCountry(project, still, EU)).toBe(true);
  });

  it('AC-MAP-006-3 after "these 13 countries" the map of Western Europe fills the view, each side within 1 px, and the world is gone', () => {
    const { x, y, width, height } = onFrame(opened, 'europe');
    for (const [side, off] of Object.entries({ left: x, top: y, right: x + width - WHOLE_FRAME.width, bottom: y + height - WHOLE_FRAME.height })) expect(Math.abs(off), side).toBeLessThanOrEqual(1);
    expect([opacityOf(opened, 'europe'), opacityOf(opened, 'world')]).toEqual([1, 0]);
  });

  it('AC-MAP-006-4 there all 13 countries are visible and quiet, and nothing shows a name', () => {
    expect(countries).toHaveLength(13);
    for (const id of countries) expect([id, opacityOf(opened, id), isQuiet(opened, id)]).toEqual([id, 1, true]);
    expect(labelled(opened)).toEqual([]);
  });

  it('AC-MAP-006-5 at every moment of the opening at least one of the two maps has opacity 1', () => {
    for (const { frame, seconds } of opening) expect(Math.max(opacityOf(frame, 'world'), opacityOf(frame, 'europe')), `at ${seconds} s`).toBe(1);
  });

  it('AC-MAP-006-6 during the opening the view only gets narrower, and the middle of the country map stays inside the frame', () => {
    const widths = opening.map(({ frame }) => frame.camera.width);
    widths.slice(1).forEach((width, index) => expect(width, `part ${index + 1}`).toBeLessThanOrEqual(widths[index]!));
    expect(widths.at(-1)).toBeLessThan(widths[0]! / 5);
    for (const { frame, seconds } of opening) expect(isInside({ ...center(onFrame(frame, 'europe')), width: 0, height: 0 }, WHOLE_FRAME), `at ${seconds} s`).toBe(true);
  });

  it('AC-MAP-006-7 while both maps show, the 13 capitals are at most 12 px apart on average and 25 px at most', () => {
    expect(CAPITALS).toHaveLength(countries.length);
    const place = (frame: FrameState, id: string, mapId: string, [lon, lat]: readonly [number, number]): { x: number; y: number } => {
      const [map, box] = [getMap(mapId)!, onFrame(frame, id)];
      const { x, y } = projectLonLat(map, lon, lat);
      return { x: box.x + (x * box.width) / map.width, y: box.y + (y * box.height) / map.height };
    };
    const both = opening.filter(({ frame }) => Math.min(opacityOf(frame, 'world'), opacityOf(frame, 'europe')) > 0.05);
    expect(both.length).toBeGreaterThan(10);
    for (const { frame, seconds } of both) {
      const apart = CAPITALS.map((capital) => {
        const [one, other] = [place(frame, 'world', 'world', capital), place(frame, 'europe', 'western-europe', capital)];
        return Math.hypot(one.x - other.x, one.y - other.y);
      });
      expect(apart.reduce((sum, each) => sum + each, 0) / apart.length, `at ${seconds} s`).toBeLessThanOrEqual(12);
      expect(Math.max(...apart), `at ${seconds} s`).toBeLessThanOrEqual(25);
    }
  });

  it('AC-MAP-006-8 after the next two lines France and then Germany are lit, each with its name, and the others are quiet', () => {
    const entered = rowsOf('market-entry').slice(0, 2).map(({ code }) => country(String(code)).id);
    expect(entered).toEqual([country('FR').id, country('DE').id]);
    for (const [index, line] of ['We started in France', 'then Germany'].entries()) {
      const still = stillAfter(project, line);
      const lit = entered.slice(0, index + 1).sort();
      expect(countries.filter((id) => isLit(still, id)).sort()).toEqual(lit);
      expect(countries.filter((id) => isQuiet(still, id))).toHaveLength(13 - lit.length);
      expect(labelled(still)).toEqual(lit);
      for (const id of lit) expect([id, opacityOf(still, `${id}-name`), isOnCountry(project, still, id)]).toEqual([id, 1, true]);
    }
  });

  const [europeLit, open, france] = stepsOf('uc-map-006') as [VerbStep, VerbStep, VerbStep];

  it('AC-MAP-006-9 back to the world, the camera and every element are as in the still with Europe lit', () => {
    const there = variantOf('uc-map-006', [europeLit, open, france, { verb: 'back', line: 'Back to the world.' }]);
    const after = looksOf(stillAfter(there, 'Back to the world'));
    expect(after).toEqual(looksOf(stillAfter(there, LIT)));
    // Nor has the way there changed the picture that it comes back to.
    expect(after).toEqual(looksOf(stillAfter(variantOf('uc-map-006', [europeLit]), LIT)));
  });

  it('AC-MAP-006-10 on into Switzerland, a zoom makes it 0.45 to 0.55 of the view', () => {
    const CH = country('CH').id;
    const there = stillAfter(variantOf('uc-map-006', [europeLit, open, { verb: 'zoom', into: CH, line: 'Closer to Switzerland.' }]), 'Closer to Switzerland');
    expect(shareOfView(there, CH)).toBeGreaterThanOrEqual(0.45);
    expect(shareOfView(there, CH)).toBeLessThanOrEqual(0.55);
  });
});
