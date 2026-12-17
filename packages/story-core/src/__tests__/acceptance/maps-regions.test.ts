import { describe, expect, it } from 'vitest';
import cantonsDrawn from '../../../../story-maps/src/generated/ch/cantons.coarse.json';
import europeDrawn from '../../../../story-maps/src/generated/western-europe.fine.json';
import { pathPoints } from '../../../../story-maps/src/path-points';
import statesDemo from '../../../../../apps/story/scripts/map-states.script.json';
import { compileScript, getMap, legendModel, projectOutlines, regionPaint } from '../../index';
import { lettersBox, regionNameFit } from '../../maps/label-size';
import type { FrameState, Project } from '../../types';
import { bounds, center, type Box } from '../../verbs/arrange';
import { overlaps } from '../../verbs/free-space';
import { lineEms, splitName } from '../../verbs/letters';
import type { VerbStep } from '../../verbs/script';
import { europe, light } from '../map-helpers';
import { compile } from '../place-helpers';
import { demo, stepsOf, variantOf } from './demo-scripts';
import {
  WHOLE_FRAME,
  allStills,
  country,
  isFullStrength,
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
  valueOf,
  wayInto,
} from './maps-helpers';

/**
 * The box of outlines as the player draws them, in units of their map. The boxes of the index come from the coarse outlines, rounded
 * to 0.1 units: with Switzerland this close, that alone is 3.07 px on one side. What a viewer sees are the fine outlines.
 */
function drawnBox(paths: readonly string[]): Box {
  const points = paths.flatMap((path) => pathPoints(path).flat());
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const DRAWN = {
  country: { elementId: 'europe', map: getMap('western-europe')!, box: drawnBox([europeDrawn.regions.CH]) },
  cantons: { elementId: 'cantons', map: getMap('ch/cantons')!, box: drawnBox(Object.values(cantonsDrawn.regions)) },
};

function drawnOnFrame(frame: FrameState, { elementId, map, box }: (typeof DRAWN)['country']): Box {
  const at = onFrame(frame, elementId);
  const [across, down] = [at.width / map.width, at.height / map.height];
  return { x: at.x + box.x * across, y: at.y + box.y * down, width: box.width * across, height: box.height * down };
}

describe('UC-MAP-007: a country opens into its regions', () => {
  const project = demo('uc-map-007');
  const customers = rowsOf('customers-by-canton').map((row) => ({ code: String(row.code), count: Number(row.customers) }));
  const idOf = (code: string): string => `cantons-${code.toLowerCase()}`;
  const ids = customers.map(({ code }) => idOf(code));
  const CH = country('CH').id;
  const [CLOSE, OPENED] = ["Let's look at Switzerland", 'canton by canton'];
  const still = stillAfter(project, OPENED);
  const opening = wayInto(project, OPENED);
  const [zoom, open, zurich] = stepsOf('uc-map-007') as [VerbStep, VerbStep, VerbStep];

  it('AC-MAP-007-1 after "canton by canton" all 26 cantons are visible and quiet, without a name or a figure', () => {
    expect(ids).toHaveLength(26);
    expect(project.story.elements.filter(({ parentId, content }) => parentId === 'cantons' && content.kind === 'map-region').map(({ id }) => id).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect([id, opacityOf(still, id), isQuiet(still, id)]).toEqual([id, 1, true]);
      expect([id, opacityOf(still, `${id}-name`), opacityOf(still, `${id}-figure`)]).toEqual([id, 0, 0]);
    }
  });

  it('AC-MAP-007-2 there the box around the cantons and that of Switzerland are the same on screen, each side within 3 px', () => {
    // These are the outlines that this story loads.
    expect(projectOutlines(project)).toEqual([{ mapId: europeDrawn.id, detail: europeDrawn.detail }, { mapId: cantonsDrawn.id, detail: cantonsDrawn.detail }]);
    const sidesOf = ({ x, y, width, height }: Box) => ({ left: x, top: y, right: x + width, bottom: y + height });
    const [outside, inside] = [sidesOf(drawnOnFrame(still, DRAWN.country)), sidesOf(drawnOnFrame(still, DRAWN.cantons))];
    for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(inside[side] - outside[side]), side).toBeLessThanOrEqual(3);
  });

  it('AC-MAP-007-3 at every moment of the opening the middles of both boxes are within 3 px on screen', () => {
    for (const { frame, seconds } of opening) {
      const cantons = bounds(ids.map((id) => onFrame(frame, id))) as Box;
      // The boxes as the engine has them, and as they are drawn.
      for (const [parts, whole] of [[cantons, onFrame(frame, CH)], [drawnOnFrame(frame, DRAWN.cantons), drawnOnFrame(frame, DRAWN.country)]] as const) {
        const [one, other] = [center(parts), center(whole)];
        expect(Math.hypot(one.x - other.x, one.y - other.y), `at ${seconds} s`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('AC-MAP-007-4 at every moment of the opening Switzerland is at full strength or every canton has opacity 1', () => {
    for (const { frame, seconds } of opening) expect(isFullStrength(frame, CH) || ids.every((id) => opacityOf(frame, id) === 1), `at ${seconds} s`).toBe(true);
  });

  it('AC-MAP-007-5 there Switzerland takes 0.8 to 0.95 of the view and is wholly inside the frame', () => {
    expect(shareOfView(still, CH)).toBeGreaterThanOrEqual(0.8);
    expect(shareOfView(still, CH)).toBeLessThanOrEqual(0.95);
    expect(isInside(onFrame(still, CH), WHOLE_FRAME)).toBe(true);
  });

  const LINES = ['Zurich', 'Bern', 'Vaud'];
  const litAfter = (line: string): string[] => ids.filter((id) => isLit(stillAfter(project, line), id)).sort();

  it('AC-MAP-007-6 after line n exactly the n cantons with the most customers are lit, and all others are quiet', () => {
    const most = [...customers].sort((a, b) => b.count - a.count).map(({ code }) => idOf(code));
    for (const [index, line] of LINES.entries()) {
      const lit = most.slice(0, index + 1).sort();
      expect(litAfter(line)).toEqual(lit);
      expect(ids.filter((id) => !isQuiet(stillAfter(project, line), id)).sort()).toEqual(lit);
    }
  });

  it('AC-MAP-007-7 each lit canton shows its name on the canton, and a quiet one shows none', () => {
    for (const [index, line] of LINES.entries()) {
      const after = stillAfter(project, line);
      const lit = litAfter(line);
      expect(lit).toHaveLength(index + 1);
      for (const id of ids) expect([id, opacityOf(after, `${id}-name`)]).toEqual([id, lit.includes(id) ? 1 : 0]);
      for (const id of lit) expect(isOnCountry(project, after, id), id).toBe(true);
    }
  });

  it('AC-MAP-007-8 back to the country, the camera and every element are as in the still before the opening', () => {
    const there = variantOf('uc-map-007', [zoom, open, zurich, { verb: 'back', line: 'Back to the country.' }]);
    const after = looksOf(stillAfter(there, 'Back to the country'));
    expect(after).toEqual(looksOf(stillAfter(there, CLOSE)));
    // Nor has the way there changed the picture that it comes back to.
    expect(after).toEqual(looksOf(stillAfter(variantOf('uc-map-007', [zoom]), CLOSE)));
  });

  /** The cantons coloured by their customers, with a legend in the free corner. */
  const coloured: Project = (() => {
    const inner = { id: 'cantons', content: { kind: 'map' as const, map: 'ch/cantons', regions: customers.map(({ code, count }) => ({ code, value: count })) } };
    const steps = [zoom, open, light('cantons', { label: 'none', legend: 'legend', legendAt: 'top-left', line: 'The darker, the more customers.' })];
    return compile([europe(['CH', 'FR', 'DE', 'IT', 'AT']), inner, { id: 'legend', content: { kind: 'legend', mapId: 'cantons' } }], steps, { show: ['europe'], line: 'Here is Europe.' }).project;
  })();
  const stepOf = (code: string): number => regionPaint(coloured, idOf(code)).step ?? 0;

  it('AC-MAP-007-9 coloured by customers, a canton with more customers never has the lower step', () => {
    for (const one of customers) {
      for (const other of customers.filter(({ count }) => count > one.count)) expect(stepOf(other.code), `${other.code} against ${one.code}`).toBeGreaterThanOrEqual(stepOf(one.code));
    }
    expect(Math.max(...customers.map(({ code }) => stepOf(code)))).toBeGreaterThanOrEqual(3);
  });

  it('AC-MAP-007-10 coloured by customers, the canton with 0 has the lowest step, and the legend goes from 0 to 1,240 without "No data"', () => {
    expect(valueOf('customers-by-canton', 'AI', 'canton')).toBe('Appenzell Innerrhoden');
    expect(valueOf('customers-by-canton', 'AI', 'customers')).toBe(0);
    const legend = legendModel(coloured, 'legend');
    expect(stepOf('AI')).toBe(1);
    expect(regionPaint(coloured, idOf('AI')).color).toBe(legend.steps[0]!.color);
    expect(legend.noData).toBeUndefined();
    expect([legend.labels[0], legend.labels.at(-1)]).toEqual(['0', '1,240']);
  });

  it('AC-MAP-007-11 coloured by customers, the legend overlaps no canton', () => {
    const after = allStills(coloured).at(-1)!;
    expect(opacityOf(after, 'legend')).toBe(1);
    expect(isInside(onFrame(after, 'legend'), WHOLE_FRAME)).toBe(true);
    for (const id of ids) expect(overlaps(onFrame(after, 'legend'), onFrame(after, id)), id).toBe(false);
  });
});

describe('UC-MAP-007, variant: Germany opens into its 16 states', () => {
  const project = compileScript(statesDemo);
  const sales = rowsOf('sales-by-state').map(({ code, revenue }) => ({ code: String(code), revenue: revenue === null ? null : Number(revenue) }));
  const idOf = (code: string): string => `states-${code.toLowerCase()}`;
  const ids = sales.map(({ code }) => idOf(code));
  const DE = country('DE').id;
  const OPENED = 'almost all of its 16 states';

  /**
   * The pairs of states whose words cover each other, line by line, as a box is wider than its
   * words. The estimate of their width is about a tenth above what is drawn.
   */
  const coveredStates = (still: FrameState): string[] => {
    const words = getMap('de/laender')!.regions.map((region) => {
      const { font, lines } = regionNameFit(region.name, region);
      const linesOf = (id: string, texts: string[], size: number, two?: 2) => {
        if (!still.elements.some(({ elementId }) => elementId === id)) return [];
        const box = lettersBox(onFrame(still, id), two);
        const height = box.height / texts.length;
        return texts.map((text, line) => ({ x: box.x + (box.width - (lineEms(text) * size) / 1.1) / 2, y: box.y + line * height, width: (lineEms(text) * size) / 1.1, height }));
      };
      const id = idOf(region.code);
      return { code: region.code, boxes: [...linesOf(`${id}-name`, lines === 2 ? splitName(region.name) : [region.name], font, lines), ...linesOf(`${id}-figure`, ['88 M'], (font / 28) * 36)] };
    });
    return words.flatMap((one, index) => words.slice(index + 1).filter((other) => one.boxes.some((box) => other.boxes.some((next) => overlaps(box, next)))).map(({ code }) => `${one.code} and ${code}`));
  };

  it('AC-MAP-007-15 opened straight from the whole map, all 16 states are visible and quiet, and Germany takes 0.8 to 0.95 of the view', () => {
    const [before, still] = [stillAfter(project, 'our largest market'), stillAfter(project, OPENED)];
    expect(before.camera).toEqual(stillAfter(project, 'our markets').camera);
    expect(ids).toHaveLength(16);
    expect(project.story.elements.filter(({ parentId, content }) => parentId === 'states' && content.kind === 'map-region').map(({ id }) => id).sort()).toEqual([...ids].sort());
    for (const id of ids) expect([id, opacityOf(still, id), isQuiet(still, id)]).toEqual([id, 1, true]);
    expect(shareOfView(still, DE)).toBeGreaterThanOrEqual(0.8);
    expect(shareOfView(still, DE)).toBeLessThanOrEqual(0.95);
  });

  it('AC-MAP-007-16 at every moment of the opening Germany is at full strength or every state has opacity 1', () => {
    const opening = wayInto(project, OPENED);
    expect(opening).toHaveLength(61);
    for (const { frame, seconds } of opening) expect(isFullStrength(frame, DE) || ids.every((id) => opacityOf(frame, id) === 1), `at ${seconds} s`).toBe(true);
  });

  it('AC-MAP-007-17 the name of every state is on its state, that of Bremen under it, and no two of the 16 cover each other', () => {
    const [open] = statesDemo.scenes[0]!.steps.filter(({ verb }) => verb === 'open') as VerbStep[];
    const inner = { id: 'states', content: { kind: 'map' as const, map: 'de/laender', regions: sales.map(({ code }) => code) } };
    const named = compile([europe(['DE']), inner], [open!, light('states', { line: 'All of them.' })], { show: ['europe'], line: 'Here is Europe.' }).project;
    const still = stillAfter(named, 'All of them');
    for (const id of ids) expect([id, opacityOf(still, `${id}-name`), isOnCountry(named, still, id)]).toEqual([id, 1, true]);
    expect(onFrame(still, 'states-hb-name').y).toBeGreaterThanOrEqual(onFrame(still, 'states-hb').y + onFrame(still, 'states-hb').height);
    expect(coveredStates(still)).toEqual([]);
  });

  it('the figures of the 16 states, up to "88 M", cover no name and no other figure either', () => {
    const regions = sales.map(({ code }) => ({ code, figure: '88 M' }));
    const { project: figures } = compile([{ id: 'states', content: { kind: 'map', map: 'de/laender', regions } }], [light('states', { label: 'figure', line: 'All of them.' })], { show: ['states'], line: 'Here are the states.' });
    const still = stillAfter(figures, 'All of them');
    expect(ids.map((id) => opacityOf(still, `${id}-figure`))).toEqual(Array(16).fill(1));
    expect(coveredStates(still)).toEqual([]);
  });

  it('AC-MAP-007-18 coloured by revenue, a state with more never has the lower step, 0 has the lowest one and Saarland the "no data" colour, and the sum is that of Germany', () => {
    const paintOf = (code: string) => regionPaint(project, idOf(code));
    const known = sales.filter((each): each is { code: string; revenue: number } => each.revenue !== null);
    // The demo shows the figures of the data set.
    expect(project.story.elements.flatMap(({ content }) => (content.kind === 'map-region' && content.region.startsWith('de/laender/') ? [{ code: content.region.split('/').at(-1), revenue: content.value }] : []))).toEqual(sales);
    for (const one of known) {
      for (const other of known.filter(({ revenue }) => revenue > one.revenue)) expect(paintOf(other.code).step, `${other.code} against ${one.code}`).toBeGreaterThanOrEqual(paintOf(one.code).step!);
    }
    expect(Math.max(...known.map(({ code }) => paintOf(code).step!))).toBeGreaterThanOrEqual(3);
    expect([valueOf('sales-by-state', 'MV', 'revenue'), valueOf('sales-by-state', 'SL', 'revenue')]).toEqual([0, null]);
    const legend = legendModel(project, 'legend');
    expect([paintOf('MV').step, paintOf('MV').color]).toEqual([1, legend.steps[0]!.color]);
    expect([paintOf('SL').isNoData, paintOf('SL').step, paintOf('SL').color]).toEqual([true, undefined, legend.noData!.color]);
    expect(known.reduce((sum, { revenue }) => sum + revenue, 0)).toBe(valueOf('sales-by-country', 'DE', 'revenue'));
  });
});
