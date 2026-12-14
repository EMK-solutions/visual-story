import { describe, expect, it } from 'vitest';
import { getFlag, getMap } from '../index';
import type { ScriptElement } from '../verbs/cards';
import { compile } from './place-helpers';

const withRegion = (map: string, region: object) => compile([{ id: 'm', content: { kind: 'map', map, regions: [region] } } as ScriptElement], [], { show: ['m'], line: 'Here.' });

describe('a flag', () => {
  it('is there for the countries of Western Europe that a story can act on, except Portugal', () => {
    const codes = ['PT', 'ES', 'FR', 'IE', 'GB', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'IT', 'DK'];
    expect(codes.every((code) => getMap('western-europe')!.regions.some((region) => region.code === code))).toBe(true);
    expect(codes.filter((code) => !getFlag(`western-europe/${code}`))).toEqual(['PT']);
  });

  it('divides its bands as the real one', () => {
    expect(getFlag('western-europe/ES')).toMatchObject({ height: 4, ground: '#aa151b', shapes: [{ path: 'M0 1h1v3h-1z', color: '#f1bf00' }, { path: 'M0 3h1v1h-1z', color: '#aa151b' }] });
    expect(getFlag('western-europe/FR')).toMatchObject({ width: 3, height: 1, fit: 'stretch' });
  });

  it('reaches the element of its country', () => {
    const { project } = withRegion('western-europe', { code: 'FR', flag: true });
    expect(project.story.elements.find(({ id }) => id === 'm-fr')!.content).toMatchObject({ flag: true });
  });

  it('may wait until the story is close to a country with a value', () => {
    const { project } = compile([{ id: 'm', content: { kind: 'map', map: 'western-europe', regions: [{ code: 'FR', flag: 'close', value: 1 }, { code: 'DE', value: 2 }, { code: 'ES', value: 3 }] } } as ScriptElement], [], { show: ['m'], line: 'Here.' });
    expect(project.story.elements.find(({ id }) => id === 'm-fr')!.content).toMatchObject({ flag: 'close', value: 1 });
  });

  it.each([
    ['a country without one', 'western-europe', { code: 'PT', flag: true }, 'there is no flag for "western-europe/PT"'],
    ['a canton with the code of a country', 'ch/cantons', { code: 'BE', flag: true }, 'there is no flag for "ch/cantons/BE"'],
    ['a country whose colour stands for a value', 'western-europe', { code: 'CH', flag: true, value: 3 }, 'would hide the colour of its "value"'],
    ['a photo beside it', 'western-europe', { code: 'CH', flag: true, photo: 'alps.jpg' }, 'it has a "flag" and a "photo"'],
  ])('is refused for %s', (_, map, region, reason) => {
    expect(() => withRegion(map, region)).toThrow(reason);
  });
});
