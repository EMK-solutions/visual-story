import { describe, expect, it } from 'vitest';
import { crowdedSnapshots, pictureIssues } from '../lint';
import { motionIssues } from '../motion-lint';
import { resolveWorldStates } from '../nesting';
import { toDraft, toSpec } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { ElementState, Project, Snapshot } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { castSpec } from '../verbs/spec-cast';
import { pictureChanges } from '../verbs/spec-compare';
import { keptIssues } from '../verbs/revise-spec';

const LABELS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];

/** The fields of a key snapshot, joined by " / ". Each comes in at once. */
function specOf(...pictures: string[]): StoryboardSpec {
  const body = pictures.map((fields, index) => `### Key snapshot: ${'abcdef'[index]}\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- reveal: together\n- say: Go.`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

function compiled(...pictures: string[]): Project {
  const result = compileStoryboardSpec(specOf(...pictures));
  if (!result.ok) throw new Error(result.issues.join('\n'));
  expect(crowdedSnapshots(result.project)).toEqual([]);
  return result.project;
}
const issuesOf = (...pictures: string[]): string[] => compileStoryboardSpec(specOf(...pictures)).issues;

const keysOf = ({ story }: Project): Snapshot[] => story.snapshots.filter(({ kind }) => kind !== 'interim');

/** How large an element, or the part that shows it, is in a key snapshot: the side of a square of its area. */
function sizeIn(project: Project, index: number, label: string): number {
  const world: Record<string, ElementState> = resolveWorldStates(project.story.elements, keysOf(project)[index]?.states ?? {});
  const id = label.toLowerCase();
  const box = world[id] ?? world[`${id}-icon`] ?? world[`${id}-title`];
  if (!box) throw new Error(`${label} does not show`);
  return Math.sqrt(box.width * box.height);
}

const LAYOUTS: ReadonlyArray<[name: string, fields: (items: string[]) => string, peers: number]> = [
  ['row', (items) => `layout: row / items: ${items.slice(0, 3).join(', ')}`, 3],
  ['column', (items) => `layout: column / items: ${items.slice(0, 4).join(', ')}`, 4],
  ['columns', (items) => `layout: columns / columns: ${items.slice(0, 2).join(', ')} | ${items.slice(2, 4).join(', ')}`, 4],
  ['grid', (items) => `layout: grid / items: ${items.slice(0, 5).join(', ')}`, 5],
  ['sidebar', (items) => `layout: sidebar / main: Hub (globe) / items: ${items.slice(0, 3).join(', ')}`, 3],
  ['ring', (items) => `layout: ring / main: Hub (globe) / items: ${items.slice(0, 5).join(', ')}`, 5],
];
const LOOKS: ReadonlyArray<[name: string, fields: string, item: (label: string) => string]> = [
  ['card', '', (label) => `${label} (star)`],
  ['text', ' / look: text', (label) => label],
  ['icon', ' / look: icon', (label) => `${label} (star)`],
  ['icon-top', ' / look: icon-top', (label) => `${label} (star)`],
  ['box', ' / look: box', (label) => label],
];

describe('bigger', () => {
  const cases = LAYOUTS.flatMap(([layout, fields, peers]) => LOOKS.map(([look, extra, item]) => [layout, look, fields(LABELS.map(item)) + extra, peers] as const));

  it.each(cases)('%s of %s: one item stands out, the others stay, nothing overlaps', (_layout, _look, picture, peers) => {
    for (const label of ['Alpha', LABELS[peers - 1] as string]) {
      const project = compiled(picture, `${picture} / bigger: ${label}`, picture);
      const peer = label === 'Alpha' ? 'Beta' : 'Alpha';
      for (const still of keysOf(project)) expect(pictureIssues(project.story.elements, still, project.frame)).toEqual([]);
      expect(sizeIn(project, 1, label) / sizeIn(project, 0, label)).toBeGreaterThan(1.15);
      // The same kind of thing, up to the letters of a text.
      expect(sizeIn(project, 1, label) / sizeIn(project, 1, peer) / (sizeIn(project, 0, label) / sizeIn(project, 0, peer))).toBeGreaterThan(1.19);
      expect(sizeIn(project, 1, peer) / sizeIn(project, 0, peer)).toBeGreaterThan(0.6);
      expect(sizeIn(project, 2, label)).toBeCloseTo(sizeIn(project, 0, label), 3);
    }
  });

  it('is 1.5 times the others where there is room', () => {
    const project = compiled('layout: row / items: Alpha (star), Beta (star), Gamma (star) / bigger: Beta');
    expect(sizeIn(project, 0, 'Beta') / sizeIn(project, 0, 'Alpha')).toBeCloseTo(1.5, 2);
    expect(sizeIn(project, 0, 'Gamma')).toBeCloseTo(sizeIn(project, 0, 'Alpha'), 3);
  });

  it('takes a box with all it holds', () => {
    const picture = 'layout: row / items: Alpha [One, Two], Beta [Three], Gamma [Four]';
    const project = compiled(picture, `${picture} / bigger: Alpha`);
    expect(sizeIn(project, 1, 'One') / sizeIn(project, 1, 'Four')).toBeGreaterThan(1.3);
  });

  it.each(['sidebar', 'ring'])('makes the main element of a %s larger than it was', (layout) => {
    const picture = `layout: ${layout} / main: Hub (globe) / items: Alpha (star), Beta (star), Gamma (star), Delta (star)`;
    const project = compiled(picture, `${picture} / bigger: hub`);
    expect(sizeIn(project, 1, 'Hub') / sizeIn(project, 0, 'Hub')).toBeGreaterThan(1.3);
  });

  it('makes the title larger, and leaves what is below as it was', () => {
    const picture = 'title: Plan / layout: row / items: Alpha (star), Beta (star)';
    const project = compiled(picture, `${picture} / bigger: Plan`, 'title: Plan / layout: row / items: Beta (star), Alpha (star) / bigger: Plan', picture);
    expect(sizeIn(project, 1, 'Plan') / sizeIn(project, 0, 'Plan')).toBeGreaterThan(1.3);
    expect(sizeIn(project, 2, 'Plan')).toBeCloseTo(sizeIn(project, 1, 'Plan'), 3);
    expect(sizeIn(project, 3, 'Plan')).toBeCloseTo(sizeIn(project, 0, 'Plan'), 3);
    expect(sizeIn(project, 1, 'Alpha')).toBeCloseTo(sizeIn(project, 0, 'Alpha'), 3);
  });

  it('comes and goes as one move, with nothing passing through another', () => {
    const picture = 'layout: row / items: Alpha (star), Beta (star), Gamma (star)';
    const project = compiled(picture, `${picture} / bigger: Beta`, picture);
    expect(project.story.snapshots.filter(({ kind }) => kind === 'interim')).toEqual([]);
    expect(motionIssues(project)).toEqual([]);
  });

  it('works in the picture of a zoom and in a changed back', () => {
    const row = 'layout: row / items: Alpha (star), Beta (star), Gamma (star)';
    const project = compiled(row, 'via: zoom into Beta / layout: row / items: One, Two, Three / bigger: Two', `via: back / ${row} / bigger: Beta`);
    expect(sizeIn(project, 1, 'Two') / sizeIn(project, 1, 'One')).toBeGreaterThan(1.3);
    expect(sizeIn(project, 2, 'Beta') / sizeIn(project, 2, 'Alpha')).toBeGreaterThan(1.3);
  });
});

describe('what the checker says about bigger', () => {
  it.each<[string, string[], string]>([
    ['not in the picture', ['items: Alpha, Beta / bigger: Sales'], '1.1 (row): bigger: "Sales" is not in this picture; name one of "Alpha", "Beta"'],
    ['a sub-item', ['items: Alpha [One, Two], Beta / bigger: One'], '1.1 (row): bigger: "One" is inside "Alpha"; name the box, or list "One" as an item of its own'],
    ['alone', ['layout: center / items: Alpha / bigger: Alpha'], '1.1 (center): bigger: nothing else is on this picture, and "Alpha" has the largest size already; leave "bigger" out'],
    ['a back that lists nothing', ['items: Alpha, Beta', 'via: zoom into Alpha', 'via: back / bigger: Beta'], '1.3 (back): "bigger" does nothing in a back without items, which shows 1.1 as it was; list the whole picture with the change, or leave it out'],
  ])('%s', (_name, pictures, issue) => {
    expect(issuesOf(...pictures)).toEqual([issue]);
  });

  it('that there is no room for it', () => {
    const box = (label: string): string => `${label} (star) [${label} one, ${label} two, ${label} three]`;
    expect(issuesOf(`title: Plan / layout: grid / items: ${LABELS.slice(0, 4).map(box).join(', ')} / bigger: Beta`)).toEqual(['1.1 (grid): no room to make "Beta" bigger than the others; leave out "bigger", or use fewer items']);
  });
});

describe('bigger as a field', () => {
  const before = specOf('items: Alpha (star), Beta (star)');
  const after = specOf('items: Alpha (star), Beta (star) / bigger: Beta');

  it('goes through text and JSON', () => {
    const parsed = parseStoryboardSpec(formatStoryboardSpec(after));
    expect(parsed.ok && parsed.spec).toEqual(after);
    expect(toSpec(toDraft(after)).scenes[0]?.snapshots[0]?.bigger).toBe('Beta');
    expect(specOf('items: Alpha, Beta / bigger: none').scenes[0]?.snapshots[0]).not.toHaveProperty('bigger');
  });

  it('counts as a change of the picture', () => {
    const [a, b] = [before, after].map((spec) => castSpec(spec).pictures[0]?.[0]);
    expect(a && b && pictureChanges(a, b)).toEqual(['bigger']);
    expect(keptIssues(before, after, { notes: [{ scene: 1, snapshot: 1, note: 'x' }], approved: [{ scene: 1, snapshot: 1 }] })[0]).toContain('it changed: bigger');
  });
});
