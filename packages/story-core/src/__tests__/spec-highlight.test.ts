import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, Project } from '../types';
import { checkSpecDraft } from '../verbs/generate-spec';
import { DIM_OPACITY, DIM_SURFACE_OPACITY } from '../verbs/place-silent';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec, type CastPicture } from '../verbs/spec-cast';
import { pictureChanges } from '../verbs/spec-compare';
import { projectOf, resultOf, specOf, statStates, type Picture } from './stat-helpers';

const PLANS: Picture = ['title: Plans / layout: row / items: Free (gift), Pro (star), Team (users)', 'Free.', 'Pro.', 'Team.'];
const GRID: Picture = ['layout: grid / grid: 2 columns / items: Ana (user), Ben (star), Cleo (box), Dan (sun)', 'Ana.', 'Ben.', 'Cleo.', 'Dan.'];

type States = Record<string, ElementState>;
/** The states of every key still, in order. */
const keys = (project: Project): States[] => project.story.snapshots.filter(({ kind }) => kind !== 'interim').map(({ states }) => states);
const lastKey = (...pictures: Picture[]): States => keys(projectOf(...pictures)).at(-1) as States;
const opacities = (states: States | undefined, ...ids: string[]): Array<number | undefined> => ids.map((id) => states?.[id]?.opacity);
const boxes = (states: States | undefined, ...ids: string[]): unknown[] => ids.map((id) => states?.[id] && [states[id].x, states[id].y, states[id].width, states[id].height]);
const issuesOf = (...pictures: Picture[]): string[] => resultOf(...pictures).issues;

describe('others: dim on what is on screen', () => {
  it('keeps one of three bright, with every element in its place (kl4-11)', () => {
    const [row, lit] = keys(projectOf(PLANS, ['items: Pro / others: dim', 'Pro is the best deal.']));
    expect(opacities(lit, 'plans', 'free', 'pro', 'team')).toEqual([1, DIM_SURFACE_OPACITY, 1, DIM_SURFACE_OPACITY]);
    expect(boxes(lit, 'plans', 'free', 'pro', 'team')).toEqual(boxes(row, 'plans', 'free', 'pro', 'team'));
  });

  it('dims a card with its parts once, not twice', () => {
    const project = projectOf(PLANS, ['items: Pro / others: dim', 'x']);
    const frame = stateAt(project, resolveTimeline(project).durationSeconds);
    const opacityOf = (id: string): number | undefined => frame.elements.find(({ elementId }) => elementId === id)?.opacity;
    expect(['free', 'free-icon', 'free-title', 'pro-title'].map(opacityOf)).toEqual([DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, 1]);
  });

  it('makes each of four larger in turn, then shows all as they were (kl4-10)', () => {
    const ids = ['ana', 'ben', 'cleo', 'dan'];
    const turns = ['Ana', 'Ben', 'Cleo', 'Dan'].map((name): Picture => [`items: ${name} / bigger: ${name} / others: dim`, `${name} again.`]);
    const [grid, ...rest] = keys(projectOf(GRID, ...turns, [GRID[0], 'All four.']));
    const all = rest.pop();
    expect(rest).toHaveLength(4);
    rest.forEach((states, turn) => {
      expect(opacities(states, ...ids)).toEqual(ids.map((_, index) => (index === turn ? 1 : DIM_SURFACE_OPACITY)));
      const widths = ids.map((id) => states[id]?.width ?? 0);
      expect(widths[turn]).toBeGreaterThan(Math.max(...widths.filter((_, index) => index !== turn)) * 1.3);
    });
    expect(opacities(all, ...ids)).toEqual([1, 1, 1, 1]);
    expect(boxes(all, ...ids)).toEqual(boxes(grid, ...ids));
  });

  it('goes from one to the next, and one that was larger is not any more', () => {
    const [row, , second] = keys(projectOf(PLANS, ['items: Pro / bigger: Pro / others: dim', 'x'], ['items: team, Free / others: dim', 'y']));
    expect(opacities(second, 'free', 'pro', 'team')).toEqual([1, DIM_SURFACE_OPACITY, 1]);
    expect(boxes(second, 'free', 'pro', 'team')).toEqual(boxes(row, 'free', 'pro', 'team'));
    expect(issuesOf(PLANS, ['items: Pro / others: dim', 'x'], ['items: Pro / others: dim', 'y'])).toEqual([expect.stringContaining('this is the same picture as 1.2')]);
  });

  it('keeps the larger item of the picture it repeats, which one of its own replaces for that highlight alone', () => {
    const led: Picture = [`${PLANS[0]} / bigger: Pro`, 'Free.', 'Pro.', 'Team.'];
    const [row, plain, own, after] = keys(projectOf(led, ['items: Team / others: dim', 'x'], ['items: Free / bigger: Free / others: dim', 'y'], ['items: Team / others: dim', 'z']));
    expect(row!['pro']!.height).toBeGreaterThan(row!['free']!.height);
    expect(boxes(plain, 'free', 'pro', 'team')).toEqual(boxes(row, 'free', 'pro', 'team'));
    expect(own!['free']!.height).toBeGreaterThan(own!['pro']!.height);
    expect(boxes(after, 'free', 'pro', 'team')).toEqual(boxes(row, 'free', 'pro', 'team'));
  });

  it('knows an element by its caption, and asks when two have the same', () => {
    const numbers: Picture = ['layout: row / look: stat / items: 1.2M — Sales, 48K — Footfall', 'a', 'b'];
    const project = projectOf(numbers, ['items: Footfall / bigger: footfall / others: dim', 'x']);
    const [sales, footfall] = project.story.elements;
    expect(project.story.elements).toHaveLength(2);
    expect(opacities(keys(project).at(-1), sales!.id, footfall!.id)).toEqual([DIM_SURFACE_OPACITY, 1]);
    const twins: Picture = ['layout: row / look: stat / items: 12 — Orders, 48 — Orders', 'a', 'b'];
    expect(issuesOf(twins, ['items: Orders / others: dim', 'x'])).toContain('1.2: "Orders" is the caption of "12" and "48"; list the one that stays bright by its label');
  });

  it('takes a caption as a new text where the picture is no highlight', () => {
    const project = projectOf(['layout: row / items: Ana (user) — Lead, Ben (star)', 'a', 'b'], ['layout: center / items: Lead', 'x']);
    expect(project.story.elements.some(({ id }) => id === 'lead')).toBe(true);
  });

  it('dims the lines of a ring with their ends', () => {
    const ring: Picture = ['layout: ring / main: Hub (sun) / items: Ana (user), Ben (star), Cleo (box)', 'h', 'a', 'b', 'c'];
    const [, one, two] = keys(projectOf(ring, ['items: Ana / others: dim', 'x'], ['items: Hub, Ben / others: dim', 'y']));
    expect(opacities(one, 'hub', 'ana', 'ben', 'hub--ana')).toEqual([DIM_OPACITY, 1, DIM_SURFACE_OPACITY, DIM_OPACITY]);
    expect(opacities(two, 'hub', 'ana', 'ben', 'hub--ana', 'hub--ben')).toEqual([1, DIM_SURFACE_OPACITY, 1, DIM_SURFACE_OPACITY, 1]);
    expect(two?.['hub--ana']?.draw).toBe(1);
  });

  it('dims a box with what it holds, and lights the whole box for a sub-item', () => {
    const first: Picture = ['layout: row / items: Sales [Leads (user), Deals (star)], Ops [Stock (box), Fleet (truck)]', 'a', 'b'];
    const [shown, box, inside] = keys(projectOf(first, ['items: Sales / others: dim', 'x'], ['items: Stock / others: dim', 'y']));
    expect([opacities(box, 'sales', 'ops'), opacities(inside, 'sales', 'ops')]).toEqual([[1, DIM_SURFACE_OPACITY], [DIM_SURFACE_OPACITY, 1]]);
    expect(boxes(inside, 'sales', 'ops')).toEqual(boxes(shown, 'sales', 'ops'));
    expect(Object.keys(inside ?? {}).sort()).toEqual(Object.keys(shown ?? {}).sort());
    const project = projectOf(first, ['items: Sales / others: dim', 'x']);
    const frame = stateAt(project, resolveTimeline(project).durationSeconds);
    expect(frame.elements.filter(({ elementId }) => ['stock', 'fleet-title'].includes(elementId)).map(({ opacity }) => opacity)).toEqual([DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY]);
  });

  it('lights a title alone, and never dims it', () => {
    expect(opacities(lastKey(PLANS, ['title: Plans / others: dim', 'x']), 'plans', 'free', 'pro', 'team')).toEqual([1, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY]);
  });

  it('shows the marks an item gets in it, and keeps the others', () => {
    const [, lit] = castSpec(specOf(PLANS, ['items: Pro — most chosen / others: dim', 'x'])).pictures.flat();
    expect(lit?.items.map(({ item, caption }) => [item.label, caption])).toEqual([['Free', undefined], ['Pro', 'most chosen'], ['Team', undefined]]);
    expect(lit?.dimmed).toEqual(['free', 'team']);
  });

  it('dims the caption, the chip and the badge with their card', () => {
    const marked: Picture = ['layout: column / numbers: yes / items: Ana (user, done) — lead, Ben (star, todo) — cook', 'a', 'b'];
    const project = projectOf(marked, ['items: Ana / others: dim', 'x']);
    const { elements } = stateAt(project, resolveTimeline(project).durationSeconds);
    const opacityOf = (id: string) => ['', '-icon', '-title', '-caption', '-flag', '-number'].map((part) => elements.find(({ elementId }) => elementId === `${id}${part}`)?.opacity);
    expect(opacityOf('ana')).toEqual([1, 1, 1, 1, 1, 1]);
    expect(opacityOf('ben')).toEqual(Array.from({ length: 6 }, () => DIM_SURFACE_OPACITY));
  });

  it('lets a highlighted item get its caption and its status, which then dim with it', () => {
    const row: Picture = ['layout: row / items: Ana (user), Ben (star), Cleo (box)', 'a', 'b', 'c'];
    const project = projectOf(row, ['items: Ana — the lead / others: dim', 'x'], ['items: Ben (done) / others: dim', 'y']);
    const [, first, second] = keys(project);
    expect(Object.keys(first ?? {})).toContain('ana-caption');
    expect(Object.keys(second ?? {})).toContain('ben-flag');
    expect(opacities(first, 'ana', 'ben', 'cleo')).toEqual([1, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY]);
    const { elements } = stateAt(project, resolveTimeline(project).durationSeconds);
    const opacityOf = (id: string): number | undefined => elements.find(({ elementId }) => elementId === id)?.opacity;
    expect(['ana-caption', 'ben-flag', 'cleo'].map(opacityOf)).toEqual([DIM_SURFACE_OPACITY, 1, DIM_SURFACE_OPACITY]);
  });

  it('does not count a number again, bright, larger or dim', () => {
    const numbers = 'layout: row / look: stat / items: 37%, 12';
    const project = projectOf([numbers, 'a', 'b'], ['items: 12 / bigger: 12 / others: dim', 'x'], ['items: 37% / others: dim', 'y'], [numbers, 'z']);
    const after = project.story.snapshots.filter(({ kind }) => kind !== 'interim').slice(1);
    expect(after).toHaveLength(3);
    for (const snapshot of after) {
      for (const state of Object.values(statStates(project, snapshot))) expect(state).not.toHaveProperty('counting');
    }
  });
});

describe('others: dim and the camera', () => {
  it('stays dim through a zoom and back', () => {
    const project = projectOf(PLANS, ['items: Pro / others: dim', 'x'], ['via: zoom into Pro', 'Close.'], ['via: back', 'Again.']);
    const frame = stateAt(project, resolveTimeline(project).durationSeconds);
    expect(['free', 'pro', 'team'].map((id) => frame.elements.find(({ elementId }) => elementId === id)?.opacity)).toEqual([DIM_SURFACE_OPACITY, 1, DIM_SURFACE_OPACITY]);
  });

  it('shows an element that was dim at full opacity in a zoom into it', () => {
    const boxed: Picture = ['layout: row / items: Sales [Leads (user), Deals (star)], Ops [Stock (box), Fleet (truck)]', 'a', 'b'];
    const cases: Array<[string, Picture[]]> = [
      ['team', [PLANS, ['items: Pro / others: dim', 'x'], ['via: zoom into Team', 'z']]],
      ['free', [PLANS, ['items: Pro / others: dim', 'x'], ['via: zoom into Pro', 'y'], ['via: back'], ['via: zoom into Free', 'z']]],
      ['team', [PLANS, ['layout: center / size: small / items: New. / others: dim', 'x'], ['via: zoom into Team', 'z']]],
      ['ops', [boxed, ['items: Sales / others: dim', 'x'], ['via: zoom into Ops', 'z']]],
      ['stock', [boxed, ['items: Sales / others: dim', 'x'], ['via: zoom into Stock', 'z']]],
    ];
    for (const [id, pictures] of cases) {
      const project = projectOf(...pictures);
      const { elements } = stateAt(project, resolveTimeline(project).durationSeconds);
      expect(elements.find(({ elementId }) => elementId === id)).toMatchObject({ visible: true, opacity: 1 });
    }
    // One that was bright needs the camera move alone, as before.
    const steps = resultOf(PLANS, ['items: Pro / others: dim', 'x'], ['via: zoom into Pro', 'z']).script?.scenes[0]?.steps;
    expect(steps?.map(({ verb }) => verb)).toEqual(['place', 'place', 'zoom']);
  });

  it('highlights in the picture the camera comes back to', () => {
    const [row, , back, all] = keys(projectOf(PLANS, ['via: zoom into Pro', 'x'], ['via: back / items: Free / others: dim', 'y'], [PLANS[0], 'z']));
    expect(opacities(back, 'plans', 'free', 'pro', 'team')).toEqual([1, 1, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY]);
    expect(boxes(back, 'free', 'pro', 'team')).toEqual(boxes(row, 'free', 'pro', 'team'));
    expect(opacities(all, 'free', 'pro', 'team')).toEqual([1, 1, 1]);
  });

  it('is refused with a move that leaves the picture, and in a back without items', () => {
    const move = '1.2 (row): others: dim does not work with a camera move; list what should come along';
    expect(issuesOf(PLANS, ['via: zoom into Pro / items: Pro, Team / others: dim', 'x'])).toContain(move);
    expect(issuesOf(PLANS, ['via: move on / items: Pro, Team / others: dim', 'x'])).toContain(move);
    expect(issuesOf(PLANS, ['via: zoom into Pro', 'x'], ['via: back / others: dim', 'y'])).toEqual([expect.stringContaining('"others" does nothing in a back without items')]);
  });
});

describe('others: dim with something new', () => {
  it('puts a closing sentence beside the dimmed items (kl4-12)', () => {
    const habits: Picture = ['layout: row / items: Check (check), Report (flag), Rest (moon)', 'a', 'b', 'c'];
    const project = projectOf(habits, ['layout: center / size: hero / items: No shortcut is worth an injury. / others: dim', 'x']);
    const [row, end] = keys(project);
    const sentence = project.story.elements.find(({ content }) => content.kind === 'text' && content.text.startsWith('No shortcut') === true)?.id ?? '';
    expect(opacities(end, 'check', 'report', 'rest', sentence)).toEqual([DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, 1]);
    expect(boxes(end, 'check', 'report', 'rest')).toEqual(boxes(row, 'check', 'report', 'rest'));
    const check = end?.check as ElementState;
    expect(end?.[sentence]?.y).toBeGreaterThanOrEqual(check.y + check.height);
  });

  it('says to let the others leave when there is no room', () => {
    const full: Picture = ['title: Habits / layout: grid / items: A (check), B (flag), C (moon), D (sun), E (box), F (star)', 'a', 'b', 'c', 'd', 'e', 'f'];
    expect(issuesOf(full, ['layout: center / size: hero / items: Safety first. / others: dim', 'x'])).toEqual([expect.stringMatching(/^1\.2 \(center\): no room beside .*let the others leave$/)]);
  });
});

describe('others: dim and a pinned logo', () => {
  const LOGO: Picture = ['layout: grid / items: Acme (sun) / at: Acme top-right / size: small', 'a'];
  const ROW: Picture = ['layout: row / items: Free (gift), Pro (star) / others: keep', 'b', 'c'];
  const PRO: Picture = ['items: Pro / others: dim', 'x'];

  it('keeps it bright in its place, from one highlight to the next', () => {
    const [, row, first, second, all] = keys(projectOf(LOGO, ROW, PRO, ['items: Free / others: dim', 'y'], ['layout: row / items: Free, Pro / others: keep', 'z']));
    expect([first, second, all].map((states) => opacities(states, 'acme', 'free', 'pro'))).toEqual([[1, DIM_SURFACE_OPACITY, 1], [1, 1, DIM_SURFACE_OPACITY], [1, 1, 1]]);
    for (const states of [first, second, all]) expect(boxes(states, 'acme', 'free', 'pro')).toEqual(boxes(row, 'acme', 'free', 'pro'));
  });

  it('keeps it bright after via: back, and beside something new', () => {
    expect(opacities(lastKey(LOGO, ROW, ['via: zoom into Pro', 'z'], ['via: back / items: Free / others: dim', 'x']), 'acme', 'free', 'pro')).toEqual([1, 1, DIM_SURFACE_OPACITY]);
    expect(opacities(lastKey(LOGO, ROW, ['layout: center / size: small / items: The end. / others: dim', 'x']), 'acme', 'free', 'pro', 'the-end')).toEqual([1, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY, 1]);
    expect(issuesOf(LOGO, ROW, ['via: zoom into Pro / items: Pro / others: dim', 'x'])).toContain('1.3 (center): others: dim does not work with a camera move; list what should come along');
  });

  it('can be highlighted itself, and is not among what is dim', () => {
    expect(opacities(lastKey(LOGO, ROW, ['items: Acme / others: dim', 'x']), 'acme', 'free', 'pro')).toEqual([1, DIM_SURFACE_OPACITY, DIM_SURFACE_OPACITY]);
    const pictures = castSpec(specOf(LOGO, ROW, ['items: Free, Pro / others: dim', 'x'])).pictures.flat() as [CastPicture, CastPicture, CastPicture];
    expect(pictureChanges(pictures[1], pictures[2])).not.toContain('what is dim');
    const [, , lit] = castSpec(specOf(LOGO, ROW, PRO)).pictures.flat() as [CastPicture, CastPicture, CastPicture];
    expect(pictureChanges(pictures[2], lit)).toContain('what is dim');
  });
});

describe('what a spotlight refuses', () => {
  const idle = (field: string): string => `1.2 (row): others: dim keeps every element in its place, so "${field}" does nothing; leave it out`;

  it('names fields that would draw another picture, and takes those that say what is there', () => {
    expect(issuesOf(PLANS, ['layout: column / items: Pro / size: hero / look: box / others: dim', 'x'])).toEqual(['layout', 'look', 'size'].map(idle));
    expect(issuesOf(PLANS, ['layout: row / items: Pro / size: large / others: dim', 'x'])).toEqual([]);
    // What the JSON of a draft has to name.
    expect(issuesOf(PLANS, ['layout: center / items: Pro / others: dim', 'x'])).toEqual([]);
  });

  it('wants something bright, and the larger one among it', () => {
    expect(issuesOf(PLANS, ['others: dim', 'x'])).toEqual(['1.2: others: dim needs something that stays bright; list it in items']);
    expect(issuesOf(PLANS, ['items: Pro / bigger: Team / others: dim', 'x'])).toEqual(['1.2 (row): bigger: "Team" is dim here; list it in items too, or leave "bigger" out']);
  });

  it('wants what only stays on screen listed in the picture before', () => {
    const pair: Picture = ['layout: row / size: small / items: Ana (user), Ben (star)', 'a', 'b'];
    const ask: Picture = ['items: Ana / others: dim', 'x'];
    expect(issuesOf(pair, ['layout: center / size: small / items: Cleo (box) / others: keep', 'c'], ask)).toEqual([expect.stringContaining(`"Ana" only stays on screen in 1.2, so others: dim can't keep it bright; list it in 1.2 too`)]);
    expect(issuesOf(pair, ['layout: row / size: small / items: Ana, Ben, Cleo (box)', 'c'], ask)).toEqual([]);
  });

  it('takes one line', () => {
    expect(issuesOf(PLANS, ['items: Pro / others: dim', 'x', 'y'])).toEqual([expect.stringContaining('nothing is new here, so it takes 1 say line, not 2')]);
  });
});

describe('a highlight in a draft and a revision', () => {
  const checked = (kind: 'draft' | 'revision', ...pictures: Picture[]) => {
    const draft = toDraft(specOf(...pictures));
    const scenes = draft.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((snapshot, index) => ({ ...snapshot, name: `k${index + 1}` })) }));
    const { issues, spec } = checkSpecDraft(JSON.stringify({ ...draft, scenes }), undefined, kind);
    return { issues, last: spec?.scenes[0]?.snapshots.at(-1) };
  };

  it('drops what does nothing from a draft, and joins its lines', () => {
    const { issues, last } = checked('draft', PLANS, ['layout: column / items: Pro / size: hero / look: box / reveal: together / others: dim', 'Pro.', 'Best deal.']);
    expect(issues).toEqual([]);
    expect(last).toEqual({ name: 'k2', items: [{ label: 'Pro' }], others: 'dim', say: ['Pro. Best deal.'] });
  });

  it('keeps bigger for the one listed item, and takes bigger alone as that item', () => {
    for (const fields of ['items: Pro / bigger: Pro / others: dim', 'bigger: Pro / others: dim']) {
      const { issues, last } = checked('draft', PLANS, [fields, 'x']);
      expect(issues).toEqual([]);
      expect(last).toMatchObject({ items: [{ label: 'Pro' }], bigger: 'Pro', others: 'dim' });
    }
    // With one new item there is nothing to be larger than.
    expect(checked('draft', PLANS, ['items: The end. / bigger: The end. / others: dim', 'x']).last).not.toHaveProperty('bigger');
  });

  it('tells a revision about such a field', () => {
    expect(checked('revision', PLANS, ['items: Pro / size: hero / others: dim', 'x']).issues).toEqual([expect.stringContaining('so "size" does nothing; leave it out')]);
    expect(checked('revision', PLANS, ['items: Pro / others: dim', 'x']).issues).toEqual([]);
  });

  it('holds an approval of the picture before it, and one of its own', () => {
    const lit = (fields: string): ReturnType<typeof specOf> => specOf(PLANS, [fields, 'x']);
    const approved = (snapshot: number) => ({ notes: [{ scene: 1, snapshot: 1, note: 'Highlight Pro next.' }], approved: [{ scene: 1, snapshot }] });
    expect(keptIssues(specOf(PLANS), lit('items: Pro / others: dim'), approved(1))).toEqual([]);
    expect(keptIssues(lit('items: Pro / others: dim'), lit('layout: center / items: Pro / others: dim'), approved(2))).toEqual([]);
    expect(keptIssues(lit('items: Pro / others: dim'), lit('items: Team / others: dim'), approved(2))).toEqual([expect.stringContaining('it changed: items')]);
  });
});
