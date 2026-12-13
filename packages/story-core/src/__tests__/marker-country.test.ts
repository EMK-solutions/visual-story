import { describe, expect, it } from 'vitest';
import { compileScript, getDataSet, getMap, markerCountry } from '../index';
import { countryMistake } from '../maps/marker-country';

const MAP = getMap('western-europe')!;
const ZURICH = { lon: 8.54, lat: 47.38 };
const PRAGUE = { lon: 14.42, lat: 50.09 };

describe('the country of a marker', () => {
  it('is the smallest one whose box holds it, right for the five offices', () => {
    const { rows } = getDataSet('offices')!;
    expect(rows).toHaveLength(5);
    for (const { city, code, longitude, latitude } of rows) expect(markerCountry(MAP, { lon: Number(longitude), lat: Number(latitude) }), String(city)).toBe(code);
  });

  it('is its own where it has one, also one the map has no region for', () => {
    expect(markerCountry(MAP, PRAGUE)).not.toBeUndefined();
    expect(markerCountry(MAP, { ...PRAGUE, country: 'CZ' })).toBe('CZ');
  });

  it('is none far from every region', () => {
    expect(markerCountry(MAP, { lon: 30.5, lat: 50.4 })).toBeUndefined();
  });

  it('is checked against the map', () => {
    for (const country of [undefined, 'CH', 'FR', 'CZ']) expect(countryMistake(MAP, { ...ZURICH, ...(country ? { country } : {}) })).toBeUndefined();
    expect(countryMistake(MAP, { ...ZURICH, country: 'ES' })).toBe('is not in Spain ("ES"): 8.54 degrees east, 47.38 degrees north');
    expect(countryMistake(MAP, { lon: -0.1, lat: 51.5, country: 'UK' })).toBe('has the country "UK"; the code of United Kingdom is "GB"');
  });

  it('stands in the script, and a wrong one stops the script', () => {
    const script = (country: string) => ({
      id: 'one',
      elements: [{ id: 'europe', content: { kind: 'map', map: 'western-europe', regions: [], markers: [{ name: 'Zurich', ...ZURICH, country }] } }],
      start: { show: ['europe'], line: 'Here.' },
      scenes: [{ title: 'One', steps: [{ verb: 'mark', markers: ['europe'], line: 'Here.' }] }],
    });
    expect(compileScript(script('CH')).story.elements.find(({ id }) => id === 'europe-zurich')?.content).toMatchObject({ country: 'CH' });
    expect(() => compileScript(script('ES'))).toThrow(/Zurich.*is not in Spain/);
    for (const country of ['ch', 'CHE']) expect(() => compileScript(script(country))).toThrow(/two capital letters/);
  });
});
