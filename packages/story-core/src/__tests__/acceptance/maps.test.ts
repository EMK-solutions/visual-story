import { describe, expect, it } from 'vitest';
import { legendModel, regionPaint, relativeLuminance, stateAt } from '../../index';
import { europe, light } from '../map-helpers';
import { compile } from '../place-helpers';
import { demo } from './demo-scripts';
import {
  allStills,
  country,
  endOfLine,
  highlightOf,
  isFullStrength,
  isLit,
  isOnCountry,
  litCodes,
  moments,
  movesOf,
  opacityOf,
  placesOf,
  quietCodes,
  regionsOf,
  rowsOf,
  shownCodes,
  startOf,
  stateOf,
  stillAfter,
  textOf,
  valueOf,
  wholeStory,
} from './maps-helpers';

const [FR, DE, ES] = [country('FR'), country('DE'), country('ES')];

describe('UC-MAP-011: regions coloured by value, with a legend', () => {
  const SALES = 'sales-by-country';
  const project = demo('uc-map-011');
  const sales = rowsOf(SALES).map(({ code, revenue }) => ({ code: code as string, revenue: revenue as number | null }));
  const withData = sales.flatMap(({ code, revenue }) => (revenue === null ? [] : [{ code, revenue }]));
  const paintOf = (code: string) => regionPaint(project, country(code).id);
  const legend = legendModel(project, 'legend');

  it('AC-MAP-011-1 after "revenue by country" all 13 countries are lit in the colour of their value, Ireland in that for no data, without figures', () => {
    const still = stillAfter(project, 'revenue by country');
    expect(litCodes(project, still)).toEqual(sales.map(({ code }) => code).sort());
    expect(sales).toHaveLength(13);
    // The colour of a value is the one the legend shows for the span the value lies in.
    const limits = project.story.elements.flatMap(({ content }) => (content.kind === 'map' ? (content.scale?.breaks ?? []) : []));
    expect(limits).toHaveLength(legend.steps.length - 1);
    for (const { code, revenue } of withData) {
      const span = limits.filter((limit) => revenue >= limit).length;
      expect([code, paintOf(code).color]).toEqual([code, legend.steps[span]!.color]);
    }
    expect(sales.filter(({ revenue }) => revenue === null).map(({ code }) => code)).toEqual(['IE']);
    expect(paintOf('IE').color).toBe(legend.noData!.color);
    expect(shownCodes(project, still, 'figure')).toEqual([]);
  });

  it('AC-MAP-011-2 a country with a higher revenue never has a lower step', () => {
    for (const one of withData) {
      for (const other of withData.filter(({ revenue }) => revenue > one.revenue)) {
        expect(paintOf(other.code).step, `${other.code} against ${one.code}`).toBeGreaterThanOrEqual(paintOf(one.code).step!);
      }
    }
  });

  it('AC-MAP-011-3 the colours get darker from each step to the next', () => {
    const luminance = legend.steps.map(({ color }) => relativeLuminance(color));
    expect(legend.steps.map(({ step }) => step)).toEqual(luminance.map((_, index) => index + 1));
    for (const [index, each] of luminance.slice(1).entries()) expect(each).toBeLessThan(luminance[index]!);
  });

  it('AC-MAP-011-4 Ireland has no step, and the colour for no data is no step\'s colour', () => {
    expect(valueOf(SALES, 'IE', 'revenue')).toBeNull();
    expect(paintOf('IE').step).toBeUndefined();
    expect(legend.steps.map(({ color }) => color)).not.toContain(paintOf('IE').color);
  });

  it('AC-MAP-011-5 the legend has an entry "No data" for that colour', () => {
    expect(legend.noData).toEqual({ label: 'No data', color: paintOf('IE').color });
    expect(opacityOf(stillAfter(project, 'revenue by country'), 'legend')).toBe(1);
  });

  it('AC-MAP-011-6 the end labels of the legend are the lowest and the highest revenue, 6 and 412', () => {
    const revenues = withData.map(({ revenue }) => revenue);
    expect([legend.labels[0], legend.labels.at(-1)]).toEqual([Math.min(...revenues), Math.max(...revenues)].map(String));
    expect([legend.labels[0], legend.labels.at(-1)]).toEqual(['6', '412']);
  });

  it('AC-MAP-011-7 the scale has three to five steps', () => {
    expect(legend.steps.length).toBeGreaterThanOrEqual(3);
    expect(legend.steps.length).toBeLessThanOrEqual(5);
  });

  it('AC-MAP-011-8 after "the strongest are Germany and France" exactly these two show name and figure, as in the data', () => {
    const still = stillAfter(project, 'he strongest are Germany and France');
    expect(shownCodes(project, still, 'name')).toEqual(['DE', 'FR']);
    expect(shownCodes(project, still, 'figure')).toEqual(['DE', 'FR']);
    for (const [code, revenue] of [['DE', 412], ['FR', 368]] as const) {
      const { name, figure } = country(code);
      expect([opacityOf(still, name), opacityOf(still, figure)]).toEqual([1, 1]);
      expect(textOf(project, name)).toBe(valueOf(SALES, code, 'country'));
      expect(Number(textOf(project, figure))).toBe(revenue);
      expect(valueOf(SALES, code, 'revenue')).toBe(revenue);
    }
  });

  it('AC-MAP-011-9 the map and the camera are identical in every still', () => {
    const [first, ...others] = allStills(project).map((still) => placesOf(project, still, 'map'));
    expect(others).toHaveLength(2);
    for (const each of others) expect(each).toEqual(first);
  });

  it('AC-MAP-011-13 each step of the scale is used by at least one country', () => {
    expect(new Set(withData.map(({ code }) => paintOf(code).step))).toEqual(new Set(legend.steps.map(({ step }) => step)));
  });
});

describe('UC-MAP-001: countries light up one by one', () => {
  const project = demo('uc-map-001');
  const ENTRY = ['FR', 'DE', 'ES'] as const;
  const stills = ['France', 'Germany', 'Spain'].map((words) => stillAfter(project, words));

  it('AC-MAP-001-1 after line n exactly n countries are lit and all others are quiet', () => {
    expect(quietCodes(project, allStills(project)[0]!)).toEqual([...ENTRY].sort());
    stills.forEach((still, index) => {
      expect(litCodes(project, still)).toEqual(ENTRY.slice(0, index + 1).sort());
      expect(quietCodes(project, still)).toEqual(ENTRY.slice(index + 1).sort());
    });
  });

  it('AC-MAP-001-2 the countries light up in the order of their entry year', () => {
    const byStart = regionsOf(project).map(({ id, code }) => ({ code, start: startOf(project, id, 'highlight') })).sort((a, b) => a.start - b.start);
    expect(new Set(byStart.map(({ start }) => start)).size).toBe(3);
    const codes = byStart.map(({ code }) => code);
    expect(codes).toEqual([...codes].sort((a, b) => Number(valueOf('market-entry', a, 'year')) - Number(valueOf('market-entry', b, 'year'))));
    expect(codes).toEqual([...ENTRY]);
  });

  it('AC-MAP-001-3 a country that is lit stays lit in every later still', () => {
    ENTRY.forEach((code, index) => {
      for (const still of stills.slice(index)) expect(isLit(still, country(code).id), code).toBe(true);
    });
  });

  it('AC-MAP-001-4 the map and the camera never move', () => {
    const first = placesOf(project, stateAt(project, 0), 'map');
    for (const still of allStills(project)) expect(placesOf(project, still, 'map')).toEqual(first);
    for (const seconds of wholeStory(project)) expect(placesOf(project, stateAt(project, seconds), 'map'), `at ${seconds} s`).toEqual(first);
  });

  it('AC-MAP-001-5 a lit country shows its name, a quiet one none, and the name starts within 0.3 s of the country', () => {
    for (const still of allStills(project)) {
      expect(shownCodes(project, still, 'name')).toEqual(litCodes(project, still));
      for (const code of litCodes(project, still)) expect(opacityOf(still, country(code).name)).toBe(1);
    }
    for (const code of ENTRY) {
      const { id, name } = country(code);
      expect(textOf(project, name)).toBe(valueOf('market-entry', code, 'country'));
      expect(Math.abs(startOf(project, name, 'opacity') - startOf(project, id, 'highlight'))).toBeLessThanOrEqual(0.3);
    }
  });

  it('AC-MAP-001-6 in every still each name is on its country, or directly under it where the map says so', () => {
    for (const still of allStills(project)) {
      for (const code of shownCodes(project, still, 'name')) expect(isOnCountry(project, still, country(code).id), code).toBe(true);
    }
    const small = compile([europe(['LU', 'BE'])], [light(['europe-lu', 'europe-be'], { line: 'Two small ones.' })], { show: ['europe'], line: 'Here is Europe.' }).project;
    const still = stillAfter(small, 'Two small ones');
    expect(['LU', 'BE'].map((code) => isOnCountry(small, still, country(code).id))).toEqual([true, true]);
    const [land, name] = [stateOf(still, 'europe-lu'), stateOf(still, 'europe-lu-name')];
    expect(name.y).toBeGreaterThan(land.y + land.height);
  });

  it('AC-MAP-001-7 at most five countries are lit and named in any still', () => {
    for (const still of allStills(project)) {
      const named = shownCodes(project, still, 'name');
      expect(litCodes(project, still).filter((code) => named.includes(code)).length).toBeLessThanOrEqual(5);
    }
  });

  it('AC-MAP-001-8 Germany, Austria and Switzerland light up together as one market, and are then lit with France', () => {
    const market = rowsOf('market-entry').filter(({ year }) => year === 2022).map(({ code }) => code as string);
    expect(market).toEqual(['DE', 'AT', 'CH']);
    const steps = [light('europe-fr', { line: 'France.' }), light(market.map((code) => country(code).id), { line: 'Then one market of three.' })];
    const variant = compile([europe(['FR', ...market, 'ES'])], steps, { show: ['europe'], line: 'Here is Europe.' }).project;
    const starts = market.map((code) => startOf(variant, country(code).id, 'highlight'));
    expect(Math.max(...starts) - Math.min(...starts)).toBeLessThanOrEqual(0.05);
    expect(Math.min(...starts)).toBeGreaterThanOrEqual(endOfLine(variant, 'France'));
    expect(litCodes(variant, stillAfter(variant, 'one market'))).toEqual(['AT', 'CH', 'DE', 'FR']);
  });
});

describe('UC-MAP-002: one country in focus, the others step back', () => {
  const project = demo('uc-map-002');
  const onGermany = stillAfter(project, 'talk about Germany');
  const onSpain = stillAfter(project, 'Now Spain');
  /** The move that passes the focus from Germany to Spain, frame by frame. */
  const pass = (() => {
    const move = movesOf(project).at(-1)!;
    return moments(move.startSeconds, move.startSeconds + move.durationSeconds).map((seconds) => stateAt(project, seconds));
  })();
  const dimOf = (frame: typeof onGermany): number => stateOf(frame, 'europe').dim ?? 0;
  const isSteppedBack = (frame: typeof onGermany, id: string): boolean => highlightOf(frame, id) >= 0.2 && highlightOf(frame, id) <= 0.5;

  it('AC-MAP-002-1 in each focus still exactly the focused country is at full strength', () => {
    const atFullStrength = (frame: typeof onGermany): string[] => regionsOf(project).filter(({ id }) => isFullStrength(frame, id)).map(({ code }) => code);
    expect(atFullStrength(onGermany)).toEqual(['DE']);
    expect(atFullStrength(onSpain)).toEqual(['ES']);
  });

  it('AC-MAP-002-2 in each focus still the other two countries are stepped back', () => {
    const steppedBack = (frame: typeof onGermany): string[] => regionsOf(project).filter(({ id }) => isSteppedBack(frame, id)).map(({ code }) => code).sort();
    expect(steppedBack(onGermany)).toEqual(['ES', 'FR']);
    expect(steppedBack(onSpain)).toEqual(['DE', 'FR']);
  });

  it('AC-MAP-002-3 in each focus still the backdrop is dimmed', () => {
    for (const still of [onGermany, onSpain]) {
      expect(dimOf(still)).toBeGreaterThanOrEqual(0.5);
      expect(dimOf(still)).toBeLessThanOrEqual(0.85);
    }
  });

  it('AC-MAP-002-4 the opacity of the focused country is 1 at every moment', () => {
    for (const seconds of wholeStory(project)) {
      const frame = stateAt(project, seconds);
      for (const { id } of [DE, ES]) expect([id, seconds, opacityOf(frame, id)]).toEqual([id, seconds, 1]);
    }
  });

  it('AC-MAP-002-5 while the focus passes, Germany only falls, Spain only rises, and they cross once', () => {
    const [germany, spain] = [DE, ES].map(({ id }) => pass.map((frame) => highlightOf(frame, id))) as [number[], number[]];
    for (const [index, each] of germany.slice(1).entries()) expect(each).toBeLessThanOrEqual(germany[index]!);
    for (const [index, each] of spain.slice(1).entries()) expect(each).toBeGreaterThanOrEqual(spain[index]!);
    const lead = germany.map((each, index) => Math.sign(Math.round((each - spain[index]!) * 1e9)));
    expect([lead[0], lead.at(-1)]).toEqual([1, -1]);
    expect(lead.filter((sign) => sign !== 0).filter((sign, index, signs) => index > 0 && sign !== signs[index - 1])).toHaveLength(1);
    expect(lead.filter((sign) => sign === 0).length).toBeLessThanOrEqual(1);
  });

  it('AC-MAP-002-6 during that move the backdrop stays as dim as in the stills, and never are both countries at full strength', () => {
    const dimInStills = Math.min(dimOf(onGermany), dimOf(onSpain));
    for (const frame of pass) {
      expect(dimOf(frame)).toBeGreaterThanOrEqual(dimInStills - 1e-9);
      expect(isFullStrength(frame, DE.id) && isFullStrength(frame, ES.id)).toBe(false);
    }
  });

  it('AC-MAP-002-7 the map, the camera and the box of every country are identical in all stills', () => {
    const [first, ...others] = allStills(project).map((still) => placesOf(project, still, 'map and countries'));
    expect(others).toHaveLength(3);
    for (const each of others) expect(each).toEqual(first);
  });

  it('AC-MAP-002-8 with entry years as figures, only the focused country shows a number: its year', () => {
    const codes = ['FR', 'DE', 'ES'];
    const regions = codes.map((code) => ({ code, figure: String(valueOf('market-entry', code, 'year')) }));
    const focus = (id: string, line: string) => light(id, { others: 'dim', label: 'figure', line });
    const steps = [light(codes.map((code) => country(code).id), { line: 'Three countries.' }), focus(DE.id, 'First Germany.'), focus(ES.id, 'Now Spain.')];
    const variant = compile([europe(regions)], steps, { show: ['europe'], line: 'Here is Europe.' }).project;
    for (const [words, code, year] of [['First Germany', 'DE', '2022'], ['Now Spain', 'ES', '2026']] as const) {
      const still = stillAfter(variant, words);
      expect(opacityOf(still, country(code).figure)).toBe(1);
      const numbers = codes.flatMap((each) => [country(each).name, country(each).figure]).filter((id) => opacityOf(still, id) > 0 && /\d/.test(textOf(variant, id)));
      expect(numbers.map((id) => [id, textOf(variant, id)])).toEqual([[country(code).figure, year]]);
    }
  });

  it('starts from France, Germany and Spain at full strength, so that stepping back is seen', () => {
    expect([FR, DE, ES].map(({ id }) => isFullStrength(stillAfter(project, 'three countries'), id))).toEqual([true, true, true]);
  });
});
