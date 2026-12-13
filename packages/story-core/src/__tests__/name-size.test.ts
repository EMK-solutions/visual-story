import { describe, expect, it } from 'vitest';
import { MARKER_LABEL, compileScript, crowdedSnapshots, getRegion, pictureIssues, regionInk, regionNameFit, resolveWorldStates, textFont, validateProject } from '../index';
import type { NameSize, Project } from '../types';
import type { InlineMapContent } from '../verbs/map-elements';
import type { VerbStep } from '../verbs/script';
import { OFFICES, light, mark } from './map-helpers';

const script = (content: Partial<InlineMapContent>, steps: VerbStep[]) => ({
  id: 'test',
  elements: [{ id: 'europe', content: { kind: 'map' as const, map: 'western-europe', regions: [], ...content } }],
  start: { show: ['europe'], line: 'Here.' },
  scenes: [{ title: 'Only', steps }],
});
const offices = (nameSize?: NameSize, ofZurich?: NameSize) =>
  script({ ...(nameSize ? { nameSize } : {}), markers: OFFICES.map((office) => (office.name === 'Zurich' && ofZurich ? { ...office, nameSize: ofZurich } : office)) }, [mark('europe'), light('europe-zurich', { label: 'figure' })]);

/** Type on the frame of every label on the last still, by the end of its id. */
function fontsOf(project: Project): Record<string, number> {
  const { elements, snapshots } = project.story;
  const world = resolveWorldStates(elements, snapshots.at(-1)!.states);
  return Object.fromEntries(elements.flatMap(({ id, content }) => (content.kind === 'text' ? [[id.replace('europe-', ''), Math.round(textFont(world[id]!.height, content.lines))]] : [])));
}
const sidesOf = ({ story }: Project) => story.elements.flatMap(({ content }) => (content.kind === 'marker' ? [content.labelAt] : []));

describe('the size of names of markers', () => {
  it('is the same without a size and with `normal`', () => {
    expect(compileScript(offices('normal'))).toEqual(compileScript(offices()));
    expect(compileScript(offices(undefined, 'normal'))).toEqual(compileScript(offices()));
  });

  it.each([['small', 18, 24], ['normal', 22, 28], ['large', 28, 36]] as const)('%s: name %i px, figure %i px, for all at once', (size, name, figure) => {
    const project = compileScript(offices(size));
    const { 'zurich-figure': zurich, ...names } = fontsOf(project);
    expect(zurich).toBe(figure);
    expect(Object.values(names)).toEqual([name, name, name, name, name]);
    // No label changes sides, and none covers another.
    expect(sidesOf(project)).toEqual(['right', 'right', 'right', 'left', 'right']);
    expect(crowdedSnapshots(project)).toEqual([]);
  });

  it('can be set for one, which wins over the map', () => {
    expect(fontsOf(compileScript(offices(undefined, 'large')))).toMatchObject({ 'zurich-name': 28, 'zurich-figure': 36, 'madrid-name': 22 });
    expect(fontsOf(compileScript(offices('large', 'small')))).toMatchObject({ 'zurich-name': 18, 'zurich-figure': 24, 'madrid-name': 28 });
    expect(fontsOf(compileScript(offices('large', 'normal')))).toMatchObject({ 'zurich-name': 22, 'zurich-figure': 28, 'madrid-name': 28 });
  });

  it('leaves the dots as they are', () => {
    const dotOf = (size: NameSize) => compileScript(offices(size)).story.snapshots.at(-1)?.states['europe-zurich'];
    expect(dotOf('large')).toEqual(dotOf('normal'));
  });

  it('is reported when large names really cover each other', () => {
    const forced = OFFICES.map((office) => ({ ...office, labelAt: 'right' as const }));
    const project = compileScript(script({ nameSize: 'large', markers: forced }, [mark('europe')]));
    expect(pictureIssues(project.story.elements, project.story.snapshots.at(-1)!, project.frame).map(({ ids }) => ids)).toContainEqual(['europe-brussels-name', 'europe-antwerp-name']);
  });
});

describe('the size of names of countries', () => {
  const CODES = ['DE', 'CH', 'DK', 'GB', 'LU'];
  const countries = (content: Partial<InlineMapContent>) => compileScript(script({ regions: CODES, ...content }, [light('europe')]));
  const fitOf = (code: string, size?: NameSize) => {
    const region = getRegion(`western-europe/${code}`)!;
    return regionNameFit(region.name, region, size);
  };

  it('goes one step up or down from the size each has by itself, never under 18', () => {
    expect(fontsOf(countries({}))).toEqual({ 'de-name': 28, 'ch-name': 22, 'dk-name': 18, 'gb-name': 28, 'lu-name': 18 });
    expect(fontsOf(countries({ nameSize: 'large' }))).toEqual({ 'de-name': 36, 'ch-name': 28, 'dk-name': 22, 'gb-name': 36, 'lu-name': 22 });
    expect(fontsOf(countries({ nameSize: 'small' }))).toEqual({ 'de-name': 22, 'ch-name': 18, 'dk-name': 18, 'gb-name': 22, 'lu-name': 18 });
    expect(countries({ nameSize: 'normal' })).toEqual(countries({}));
  });

  it('takes two lines only where one does not fit the land at that size', () => {
    expect([fitOf('GB', 'small'), fitOf('GB'), fitOf('GB', 'large'), fitOf('DE', 'large')]).toEqual([{ font: 22 }, { font: 28, lines: 2 }, { font: 36, lines: 2 }, { font: 36 }]);
  });

  it('scales the figure along, and can be set for one country', () => {
    const fonts = fontsOf(countries({ regions: ['DE', { code: 'CH', figure: '41', nameSize: 'large' }] }));
    expect(fonts).toEqual({ 'de-name': 28, 'ch-name': 28, 'ch-figure': 36 });
  });

  it('works with two-letter names', () => {
    expect(fontsOf(countries({ names: 'code', nameSize: 'large' }))).toEqual({ 'de-name': 36, 'ch-name': 36, 'dk-name': 36, 'gb-name': 36, 'lu-name': 22 });
  });

  it('keeps the name of Luxembourg under its country', () => {
    const { story } = countries({ nameSize: 'large' });
    const world = resolveWorldStates(story.elements, story.snapshots.at(-1)!.states);
    const [country, name] = [world['europe-lu']!, world['europe-lu-name']!];
    expect(name.y).toBeCloseTo(country.y + country.height + 2);
    expect(name.x + name.width / 2).toBeCloseTo(country.x + country.width / 2);
  });

  it('turns a name dark on a light stage when the larger letters run off its land', () => {
    const inkOf = (nameSize: NameSize) => regionInk({ ...countries({ nameSize }), theme: { palette: {}, background: '#f8fafc' } }, 'europe-gb', 1)?.color;
    expect([inkOf('normal'), inkOf('large')]).toEqual(['#ffffff', '#0f172a']);
  });
});

describe('a size that does not exist', () => {
  it.each([
    ['of the map', { nameSize: 'huge' }, 'elements.0.content.nameSize'],
    ['of a country', { regions: [{ code: 'FR', nameSize: 'huge' }] }, 'elements.0.content.regions.0.nameSize'],
    ['of a marker', { markers: [{ ...OFFICES[0]!, nameSize: 30 }] }, 'elements.0.content.markers.0.nameSize'],
  ])('%s is reported with its path', (_name, content, path) => {
    expect(() => compileScript(script(content as unknown as Partial<InlineMapContent>, []))).toThrow(`${path}: Invalid option: expected one of "small"|"normal"|"large"`);
  });

  it('is reported in a project too', () => {
    const project = compileScript(offices());
    const odd = { ...project, story: { ...project.story, elements: project.story.elements.map((element) => (element.content.kind === 'marker' ? { ...element, content: { ...element.content, nameSize: 'huge' } } : element)) } };
    const result = validateProject(odd);
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).toContain('nameSize');
  });
});

it('the sizes of marker names are these', () => {
  expect(MARKER_LABEL.fonts).toEqual({ small: { name: 18, figure: 24 }, normal: { name: 22, figure: 28 }, large: { name: 28, figure: 36 } });
});
