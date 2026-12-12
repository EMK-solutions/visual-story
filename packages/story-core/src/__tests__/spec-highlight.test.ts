import { describe, expect, it, vi } from 'vitest';
import { toDraft } from '../spec-draft';
import { resolveTimeline, stateAt } from '../timeline';
import type { ElementState, Project } from '../types';
import { checkSpecDraft } from '../verbs/generate-spec';
import { DIM_OPACITY } from '../verbs/place-silent';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { projectOf, resultOf, specOf, statStates, type Picture } from './stat-helpers';

// The caption belongs to another track: here it is built.
vi.mock('../verbs/features/caption', async (original) => {
  const { CAPTION } = await original<typeof import('../verbs/features/caption')>();
  const { arrivesIn: _later, ...built } = CAPTION;
  return { CAPTION: built };
});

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
    expect(opacities(lit, 'plans', 'free', 'pro', 'team')).toEqual([1, DIM_OPACITY, 1, DIM_OPACITY]);
    expect(boxes(lit, 'plans', 'free', 'pro', 'team')).toEqual(boxes(row, 'plans', 'free', 'pro', 'team'));
  });

  it('dims a card with its parts once, not twice', () => {
    const project = projectOf(PLANS, ['items: Pro / others: dim', 'x']);
    const frame = stateAt(project, resolveTimeline(project).durationSeconds);
    const opacityOf = (id: string): number | undefined => frame.elements.find(({ elementId }) => elementId === id)?.opacity;
    expect(['free', 'free-icon', 'free-title', 'pro-title'].map(opacityOf)).toEqual([DIM_OPACITY, DIM_OPACITY, DIM_OPACITY, 1]);
  });

  it('makes each of four larger in turn, then shows all as they were (kl4-10)', () => {
    const ids = ['ana', 'ben', 'cleo', 'dan'];
    const turns = ['Ana', 'Ben', 'Cleo', 'Dan'].map((name): Picture => [`items: ${name} / bigger: ${name} / others: dim`, `${name} again.`]);
    const [grid, ...rest] = keys(projectOf(GRID, ...turns, [GRID[0], 'All four.']));
    const all = rest.pop();
    expect(rest).toHaveLength(4);
    rest.forEach((states, turn) => {
      expect(opacities(states, ...ids)).toEqual(ids.map((_, index) => (index === turn ? 1 : DIM_OPACITY)));
      const widths = ids.map((id) => states[id]?.width ?? 0);
      expect(widths[turn]).toBeGreaterThan(Math.max(...widths.filter((_, index) => index !== turn)) * 1.3);
    });
    expect(opacities(all, ...ids)).toEqual([1, 1, 1, 1]);
    expect(boxes(all, ...ids)).toEqual(boxes(grid, ...ids));
  });

  it('goes from one to the next, and one that was larger is not any more', () => {
    const [row, , second] = keys(projectOf(PLANS, ['items: Pro / bigger: Pro / others: dim', 'x'], ['items: team, Free / others: dim', 'y']));
    expect(opacities(second, 'free', 'pro', 'team')).toEqual([1, DIM_OPACITY, 1]);
    expect(boxes(second, 'free', 'pro', 'team')).toEqual(boxes(row, 'free', 'pro', 'team'));
    expect(issuesOf(PLANS, ['items: Pro / others: dim', 'x'], ['items: Pro / others: dim', 'y'])).toEqual([expect.stringContaining('this is the same picture as 1.2')]);
  });

  it('dims the lines of a ring with their ends', () => {
    const ring: Picture = ['layout: ring / main: Hub (sun) / items: Ana (user), Ben (star), Cleo (box)', 'h', 'a', 'b', 'c'];
    const [, one, two] = keys(projectOf(ring, ['items: Ana / others: dim', 'x'], ['items: Hub, Ben / others: dim', 'y']));
    expect(opacities(one, 'hub', 'ana', 'ben', 'hub--ana')).toEqual([DIM_OPACITY, 1, DIM_OPACITY, DIM_OPACITY]);
    expect(opacities(two, 'hub', 'ana', 'ben', 'hub--ana', 'hub--ben')).toEqual([1, DIM_OPACITY, 1, DIM_OPACITY, 1]);
    expect(two?.['hub--ana']?.draw).toBe(1);
  });

  it('dims a box with what it holds, and lights the whole box for a sub-item', () => {
    const first: Picture = ['layout: row / items: Sales [Leads (user), Deals (star)], Ops [Stock (box), Fleet (truck)]', 'a', 'b'];
    const [shown, box, inside] = keys(projectOf(first, ['items: Sales / others: dim', 'x'], ['items: Stock / others: dim', 'y']));
    expect([opacities(box, 'sales', 'ops'), opacities(inside, 'sales', 'ops')]).toEqual([[1, DIM_OPACITY], [DIM_OPACITY, 1]]);
    expect(boxes(inside, 'sales', 'ops')).toEqual(boxes(shown, 'sales', 'ops'));
    expect(Object.keys(inside ?? {}).sort()).toEqual(Object.keys(shown ?? {}).sort());
    const project = projectOf(first, ['items: Sales / others: dim', 'x']);
    const frame = stateAt(project, resolveTimeline(project).durationSeconds);
    expect(frame.elements.filter(({ elementId }) => ['stock', 'fleet-title'].includes(elementId)).map(({ opacity }) => opacity)).toEqual([DIM_OPACITY, DIM_OPACITY]);
  });

  it('lights a title alone, and never dims it', () => {
    expect(opacities(lastKey(PLANS, ['title: Plans / others: dim', 'x']), 'plans', 'free', 'pro', 'team')).toEqual([1, DIM_OPACITY, DIM_OPACITY, DIM_OPACITY]);
  });

  it('shows the marks an item gets in it, and keeps the others', () => {
    const [, lit] = castSpec(specOf(PLANS, ['items: Pro — most chosen / others: dim', 'x'])).pictures.flat();
    expect(lit?.items.map(({ item, caption }) => [item.label, caption])).toEqual([['Free', undefined], ['Pro', 'most chosen'], ['Team', undefined]]);
    expect(lit?.dimmed).toEqual(['free', 'team']);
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
    expect(['free', 'pro', 'team'].map((id) => frame.elements.find(({ elementId }) => elementId === id)?.opacity)).toEqual([DIM_OPACITY, 1, DIM_OPACITY]);
  });

  it('highlights in the picture the camera comes back to', () => {
    const [row, , back, all] = keys(projectOf(PLANS, ['via: zoom into Pro', 'x'], ['via: back / items: Free / others: dim', 'y'], [PLANS[0], 'z']));
    expect(opacities(back, 'plans', 'free', 'pro', 'team')).toEqual([1, 1, DIM_OPACITY, DIM_OPACITY]);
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
    expect(opacities(end, 'check', 'report', 'rest', sentence)).toEqual([DIM_OPACITY, DIM_OPACITY, DIM_OPACITY, 1]);
    expect(boxes(end, 'check', 'report', 'rest')).toEqual(boxes(row, 'check', 'report', 'rest'));
    const check = end?.check as ElementState;
    expect(end?.[sentence]?.y).toBeGreaterThanOrEqual(check.y + check.height);
  });

  it('says to let the others leave when there is no room', () => {
    const full: Picture = ['title: Habits / layout: grid / items: A (check), B (flag), C (moon), D (sun), E (box), F (star)', 'a', 'b', 'c', 'd', 'e', 'f'];
    expect(issuesOf(full, ['layout: center / size: hero / items: Safety first. / others: dim', 'x'])).toEqual([expect.stringMatching(/^1\.2 \(center\): no room beside .*let the others leave$/)]);
  });

  it('keeps a pinned logo in its place, dim like the rest', () => {
    const logo: Picture = ['layout: grid / items: Acme (sun) / at: Acme top-right / size: small', 'a'];
    const pictures: Picture[] = [logo, ['layout: row / items: Free (gift), Pro (star) / others: keep', 'b', 'c'], ['items: Pro / others: dim', 'x'], ['layout: row / items: Free, Pro / others: keep', 'y']];
    const [, , lit, all] = keys(projectOf(...pictures));
    expect(opacities(lit, 'acme', 'free', 'pro')).toEqual([DIM_OPACITY, DIM_OPACITY, 1]);
    expect(opacities(all, 'acme', 'free', 'pro')).toEqual([1, 1, 1]);
    expect(boxes(all, 'acme')).toEqual(boxes(lit, 'acme'));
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
