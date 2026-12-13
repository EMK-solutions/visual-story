import { describe, expect, it } from 'vitest';
import { getMap, getRegion, projectLonLat, regionFill, regionPaint, resolveTimeline, stateAt } from '../../index';
import type { FrameState, Project } from '../../types';
import { center, type Box } from '../../verbs/arrange';
import { overlaps } from '../../verbs/free-space';
import { lettersBox } from '../../maps/label-size';
import type { InlineMapMarker } from '../../verbs/map-elements';
import type { VerbStep } from '../../verbs/script';
import { europe, mark, officeStory } from '../map-helpers';
import { compile } from '../place-helpers';
import { demo } from './demo-scripts';
import {
  allStills,
  boxOf,
  country,
  endOfLine,
  highlightOf,
  isFullStrength,
  moments,
  movesOf,
  officesOf,
  onFrame,
  opacityOf,
  regionsOf,
  rowsOf,
  shareOfView,
  startOf,
  stateOf,
  stillAfter,
  textOf,
  valueOf,
} from './maps-helpers';

const EUROPE = getMap('western-europe')!;
const isInside = (inner: Box, outer: Box): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

describe('UC-MAP-012: offices or sites appear as markers', () => {
  const project = demo('uc-map-012');
  const offices = officesOf();
  const ids = offices.map(({ id }) => id);
  const markersOf = ({ story }: Project): string[] => story.elements.filter(({ content }) => content.kind === 'marker').map(({ id }) => id);
  const FIVE = 'We have five offices';
  const LARGEST = 'Zurich is the largest';
  const markerOf = (label: string): string => label.replace(/-(name|figure)$/, '');
  /** The names and figures that show. */
  const labelsOf = (still: FrameState, of: readonly string[] = ids): string[] => of.flatMap((id) => [`${id}-name`, `${id}-figure`]).filter((id) => opacityOf(still, id) > 0);

  it('AC-MAP-012-1 the demo has exactly five markers, one per office in the data', () => {
    expect(offices).toHaveLength(5);
    expect(markersOf(project)).toEqual(ids);
  });

  it('AC-MAP-012-2 during that one line each marker starts after the one before it, in the order of the data', () => {
    const starts = ids.map((id) => startOf(project, id, 'opacity'));
    starts.slice(1).forEach((start, index) => expect(start, ids[index + 1]).toBeGreaterThan(starts[index]!));
    // The markers drop in the move that leads to the line.
    expect(starts[0]).toBeGreaterThanOrEqual(endOfLine(project, 'This is where we work'));
    expect(starts.at(-1)).toBeLessThan(endOfLine(project, FIVE));
  });

  it('AC-MAP-012-3 at the end of that line all five markers are visible', () => {
    const still = stillAfter(project, FIVE);
    expect(ids.map((id) => opacityOf(still, id))).toEqual([1, 1, 1, 1, 1]);
  });

  it('AC-MAP-012-4 the place of each marker, from its longitude and latitude, is inside the box of its country, and the marker is there', () => {
    const still = stillAfter(project, FIVE);
    const map = stateOf(still, 'europe');
    for (const { id, code, lon, lat } of offices) {
      const at = projectLonLat(EUROPE, lon, lat);
      expect(isInside({ ...at, width: 0, height: 0 }, getRegion(`western-europe/${code}`)!.box), id).toBe(true);
      const drawn = center(stateOf(still, id));
      expect(drawn.x, id).toBeCloseTo(map.x + (at.x * map.width) / EUROPE.width, 3);
      expect(drawn.y, id).toBeCloseTo(map.y + (at.y * map.height) / EUROPE.height, 3);
    }
  });

  it('AC-MAP-012-5 each marker has a label with its city, and no label overlaps another label or a marker in any still', () => {
    for (const { id, city } of offices) expect(textOf(project, `${id}-name`)).toBe(city);
    for (const still of allStills(project).slice(1)) {
      const labels = labelsOf(still);
      expect(labels).toEqual(expect.arrayContaining(ids.map((id) => `${id}-name`)));
      for (const label of labels) {
        const [box, letters] = [stateOf(still, label), lettersBox(stateOf(still, label))];
        for (const other of [...labels, ...ids].filter((id) => id !== label)) {
          // Name and figure of one marker are the two lines of one label: their boxes have a little air in common, their letters not.
          const isSameLabel = labels.includes(other) && markerOf(label) === markerOf(other);
          const touches = isSameLabel ? overlaps(letters, lettersBox(stateOf(still, other))) : overlaps(box, stateOf(still, other));
          expect(touches, `${label} and ${other}`).toBe(false);
        }
      }
    }
  });

  it('AC-MAP-012-6 at most ten markers carry a label', () => {
    for (const still of allStills(project)) {
      expect(markersOf(project).filter((id) => labelsOf(still, markersOf(project)).some((label) => markerOf(label) === id)).length).toBeLessThanOrEqual(10);
    }
  });

  it('AC-MAP-012-7 after "Zurich is the largest" its marker is 1.3 to 2 times as large, and its label shows 180', () => {
    const [before, after] = [stillAfter(project, FIVE), stillAfter(project, LARGEST)];
    const largest = [...offices].sort((a, b) => b.headcount - a.headcount)[0]!;
    expect(largest).toMatchObject({ city: 'Zurich', headcount: 180 });
    const growth = onFrame(after, largest.id).width / onFrame(before, largest.id).width;
    expect(growth).toBeGreaterThanOrEqual(1.3);
    expect(growth).toBeLessThanOrEqual(2);
    expect(opacityOf(after, `${largest.id}-figure`)).toBe(1);
    expect(textOf(project, `${largest.id}-figure`)).toMatch(new RegExp(`\\b${largest.headcount}\\b`));
  });

  it('AC-MAP-012-8 with the size by headcount, a larger headcount is never a smaller marker', () => {
    const markers: InlineMapMarker[] = offices.map(({ city, lon, lat, headcount }) => ({ name: city, lon, lat, value: headcount }));
    const variant = compile([{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers, markerSize: 'value' } }], [mark('europe')], { show: ['europe'], line: 'This is where we work.' }).project;
    const still = stillAfter(variant, 'Our offices');
    const widths = [...offices].sort((a, b) => a.headcount - b.headcount).map(({ id }) => stateOf(still, id).width);
    widths.slice(1).forEach((width, index) => expect(width).toBeGreaterThanOrEqual(widths[index]!));
    expect(widths.at(-1)).toBeGreaterThan(widths[0]!);
  });

  /** The camera goes towards Belgium and changes nothing else: every picture of that move, after the one it starts from. */
  const towardsBelgium = (() => {
    const steps: VerbStep[] = [mark('europe'), { verb: 'zoom', into: 'europe-be', fill: 0.5, others: 'keep', line: 'Two of them are close together.' }];
    const variant = officeStory(steps, ['BE']).project;
    const move = movesOf(variant).at(-1)!;
    const frames = moments(move.startSeconds, move.startSeconds + move.durationSeconds).map((seconds) => stateAt(variant, seconds));
    return { start: stillAfter(variant, 'Our offices'), frames };
  })();

  it('AC-MAP-012-9 while the camera goes towards Belgium, each marker is within 1 px of its city at every moment', () => {
    const { frames } = towardsBelgium;
    expect(frames.at(-1)!.camera.width).toBeLessThan(frames[0]!.camera.width / 4);
    for (const frame of frames) {
      const map = onFrame(frame, 'europe');
      for (const { id, lon, lat } of offices) {
        const at = projectLonLat(EUROPE, lon, lat);
        const dot = center(onFrame(frame, id));
        const off = Math.hypot(dot.x - (map.x + (at.x * map.width) / EUROPE.width), dot.y - (map.y + (at.y * map.height) / EUROPE.height));
        expect(off, id).toBeLessThanOrEqual(1);
      }
    }
  });

  it('AC-MAP-012-10 and it has the same size on screen as where the zoom starts', () => {
    const { start, frames } = towardsBelgium;
    for (const id of ids) {
      const { width, height } = onFrame(start, id);
      expect(width).toBeGreaterThan(0);
      for (const frame of frames) {
        const now = onFrame(frame, id);
        expect(now.width, id).toBeCloseTo(width, 2);
        expect(now.height, id).toBeCloseTo(height, 2);
      }
    }
  });
});

describe('UC-MAP-003: zoom from the map into a country and show its numbers', () => {
  const SALES = 'sales-by-country';
  const project = demo('uc-map-003');
  const CH = country('CH').id;
  const LINE = 'Switzerland is one of our smaller markets';
  const still = stillAfter(project, LINE);
  const NUMBERS = { revenue: 'revenue', margin: 'margin' } as const;
  const shownNumber = (frame: FrameState, id: string): number => {
    const { value, counted } = stateOf(frame, id);
    if (value === undefined) throw new Error(`"${id}" shows no number`);
    return value * (counted ?? 1);
  };
  const dimOf = (frame: FrameState): number => stateOf(frame, 'europe').dim ?? 0;
  /** A zoom into a country of the data, with its revenue and margin. */
  const zoomInto = (code: string, rest: Partial<Extract<VerbStep, { verb: 'zoom' }>> = {}): Project => {
    const stats = Object.values(NUMBERS).map((column) => ({ id: column, content: { kind: 'stat' as const, value: Number(valueOf(SALES, code, column)), label: column } }));
    const step: VerbStep = { verb: 'zoom', into: country(code).id, reveal: stats.map(({ id }) => id), line: 'Into one country.', ...rest };
    return compile([europe(rowsOf(SALES).map((row) => String(row.code))), ...stats], [step], { show: ['europe'], line: 'Here is Europe.' }).project;
  };

  it('AC-MAP-003-1 in the zoom still Switzerland fills 0.45 to 0.55 of the view', () => {
    expect(shareOfView(still, CH)).toBeGreaterThanOrEqual(0.45);
    expect(shareOfView(still, CH)).toBeLessThanOrEqual(0.55);
  });

  it('AC-MAP-003-2 the rest of the map is as faint as `others` says, the other countries look like the land around them, and Switzerland is at full strength', () => {
    const faded = stillAfter(zoomInto('CH', { others: 'fade' }), 'Into one country');
    expect(dimOf(still)).toBe(0.7);
    expect(dimOf(faded)).toBeGreaterThanOrEqual(0.9);
    for (const frame of [still, faded]) {
      expect(isFullStrength(frame, CH)).toBe(true);
      const others = regionsOf(project).filter(({ id }) => id !== CH);
      expect(others).toHaveLength(12);
      for (const { id } of others) {
        // Its colour is the land's, as strong as the dimmed land around it, and nothing makes it fainter than that.
        const land = '#2b374a';
        const fill = regionFill(regionPaint(project, id).color, highlightOf(frame, id), dimOf(frame), land);
        expect(fill.color, id).toBe(land);
        expect(fill.opacity, id).toBeCloseTo(1 - dimOf(frame));
        expect(opacityOf(frame, id), id).toBe(1);
      }
    }
  });

  it('AC-MAP-003-3 Switzerland is fully inside the frame at every moment of the zoom in', () => {
    const [move] = movesOf(project);
    expect(move!.toSnapshotId).toBe(resolveTimeline(project).segments.flatMap((segment) => (segment.kind === 'hold' ? [segment.snapshotId] : []))[1]);
    for (const seconds of moments(move!.startSeconds, move!.startSeconds + move!.durationSeconds)) {
      expect(isInside(onFrame(stateAt(project, seconds), CH), { x: 0, y: 0, width: 1920, height: 1080 }), `at ${seconds} s`).toBe(true);
    }
  });

  it('AC-MAP-003-4 the two numbers end at the revenue and the margin of Switzerland in the data', () => {
    expect(Object.values(NUMBERS).map((id) => shownNumber(still, id))).toEqual([41, 27.5]);
    for (const [column, id] of Object.entries(NUMBERS)) {
      expect(shownNumber(still, id)).toBe(valueOf(SALES, 'CH', column));
      expect(opacityOf(still, id)).toBe(1);
    }
  });

  it('AC-MAP-003-5 each number only rises while it counts up, and reaches its value before its line ends', () => {
    const end = endOfLine(project, LINE);
    for (const id of Object.values(NUMBERS)) {
      const from = startOf(project, id, 'opacity');
      const counts = moments(from, end - 0.001).map((seconds) => shownNumber(stateAt(project, seconds), id));
      expect(counts[0]).toBe(0);
      counts.slice(1).forEach((count, index) => expect(count).toBeGreaterThanOrEqual(counts[index]!));
      expect(shownNumber(stateAt(project, end - 0.1), id)).toBe(shownNumber(still, id));
    }
  });

  it('AC-MAP-003-6 in the zoom still the numbers do not overlap the box of Switzerland', () => {
    for (const id of Object.values(NUMBERS)) expect(overlaps(stateOf(still, id), stateOf(still, CH)), id).toBe(false);
  });

  it('AC-MAP-003-7 after "Back to the whole picture" the camera and every element are as in the first still', () => {
    const looks = (frame: FrameState) => ({
      camera: frame.camera,
      elements: frame.elements.map((element) => ({ id: element.elementId, box: boxOf(element), highlight: element.highlight, dim: element.dim, opacity: element.opacity })),
    });
    expect(looks(stillAfter(project, 'Back to the whole picture'))).toEqual(looks(allStills(project)[0]!));
  });

  it('AC-MAP-003-8 France ends at the same share of the view, with a smaller camera scale', () => {
    const france = stillAfter(zoomInto('FR'), 'Into one country');
    expect(shareOfView(france, country('FR').id)).toBeGreaterThanOrEqual(0.45);
    expect(shareOfView(france, country('FR').id)).toBeLessThanOrEqual(0.55);
    expect(1 / france.camera.width).toBeLessThan(1 / still.camera.width);
  });
});
