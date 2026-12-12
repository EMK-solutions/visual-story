import { describe, expect, it } from 'vitest';
import { SEQUENCE } from '../layouts/entries/sequence';
import { pictureIssues } from '../lint';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { ElementState, Project } from '../types';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { keptIssues } from '../verbs/revise-spec';
import { resolveWorldStates } from '../nesting';

/** Each string is one key snapshot: its fields, one per line; `say` lines separated by `/`. */
function specOf(...snapshots: string[]): StoryboardSpec {
  const field = (line: string): string => (/^\s*say:/.test(line) ? ['- say:', ...line.trim().slice(4).split('/').map((each) => `  - ${each.trim()}`)].join('\n') : `- ${line.trim()}`);
  const body = snapshots.map((fields, index) => `### Key snapshot: k${index + 1}\n${fields.trim().split('\n').map(field).join('\n')}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const compiled = (...snapshots: string[]) => compileStoryboardSpec(specOf(...snapshots));
const issuesOf = (...snapshots: string[]): string[] => compiled(...snapshots).issues;
function projectOf(...snapshots: string[]): Project {
  const result = compiled(...snapshots);
  if (!result.ok) throw new Error(result.issues.join('\n'));
  return result.project;
}

const STEPS = ['Order placed', 'Packed', 'On the truck', 'At your door', 'Review', 'Done'];
const ICONS = ['shopping-cart', 'package', 'truck', 'house', 'search', 'check'];
const steps = (count: number): string[] => STEPS.slice(0, count);
const withIcons = (count: number): string => steps(count).map((step, index) => `${step} (${ICONS[index]})`).join(', ');
const says = (count: number): string => `say: ${steps(count).map((step) => `${step}.`).join(' / ')}`;
const sequence = (count: number, more = ''): string => `layout: sequence\nitems: ${withIcons(count)}\n${more ? `${more}\n` : ''}${says(count)}`;

/** The key stills of a project and the world boxes in each. */
function stills(project: Project) {
  const { elements, snapshots } = project.story;
  return snapshots.filter(({ kind }) => kind !== 'interim').map((snapshot) => ({ snapshot, world: resolveWorldStates(elements, snapshot.states) }));
}
const drawn = (world: Record<string, ElementState>, id: string): number => world[id]?.draw ?? 0;
const arrowsIn = (project: Project, still: number): string[] => Object.entries(project.story.snapshots[still]!.states).filter(([id, state]) => id.includes('--') && (state.draw ?? 0) > 0.99).map(([id]) => id);
const anyStill = (project: Project, id: string): ElementState => project.story.snapshots.map(({ states }) => states[id]).find((state) => state !== undefined)!;

describe('the look nobody asked for', () => {
  const contentOf = (id: string, ...snapshots: string[]) => projectOf(...snapshots).story.elements.find((element) => element.id === id)!.content;

  it('is the icon over the label across, and beside it down', () => {
    expect(contentOf('packed', sequence(4))).toMatchObject({ variant: 'icon-top', surface: 'none' });
    expect(contentOf('packed', sequence(4, 'direction: down'))).not.toHaveProperty('variant');
    expect(contentOf('packed', sequence(4, 'look: icon-label'))).not.toHaveProperty('variant');
    // A step without an icon can't have it over its label, so no step has.
    expect(contentOf('order-placed', `layout: sequence\nitems: Order placed (shopping-cart), Packed, On the truck\n${says(3)}`)).not.toHaveProperty('variant');
  });

  it('is that of the steps on screen already', () => {
    const row = `layout: row\nitems: ${withIcons(2)}\n${says(2)}`;
    const after = `layout: sequence\nitems: ${withIcons(3)}\nsay: On the truck.`;
    expect(contentOf('on-the-truck', row, after)).not.toHaveProperty('variant');
    expect(issuesOf(row, after)).toEqual([]);
  });

  it('fills the cells between the arrows', () => {
    const [still] = stills(projectOf(sequence(4, 'look: box')));
    const boxes = Object.entries(still!.world).filter(([id]) => ['order-placed', 'packed', 'on-the-truck', 'at-your-door'].includes(id)).map(([, box]) => box);
    expect(boxes[1]!.x - (boxes[0]!.x + boxes[0]!.width)).toBeCloseTo(110, 0);
  });
});

describe('the layout entry', () => {
  it('is built: nothing says it arrives later, and its cards take the shape of their cells', () => {
    expect(SEQUENCE.arrivesIn).toBeUndefined();
    expect(SEQUENCE.isTiled).toBe(true);
    expect(issuesOf(sequence(4))).toEqual([]);
  });

  it.each([3, 4, 5, 6])('lays out %i steps across and down without overlap or cut text', (count) => {
    for (const direction of ['across', 'down']) {
      for (const look of ['icon-top', 'box', 'icon-label']) {
        const fields = sequence(count, `direction: ${direction}\nlook: ${look}`);
        const result = compiled(fields);
        if (!result.ok) {
          // What does not fit says what to do.
          expect(result.issues.join(' ')).toMatch(/do not fit in a sequence|Use /);
          continue;
        }
        const { elements, snapshots } = result.project.story;
        expect(pictureIssues(elements, snapshots.at(-1)!, result.project.frame), `${count} ${direction} ${look}`).toEqual([]);
      }
    }
  });

  it('fits six steps across in the shape of icon-top, and five down in icon-label', () => {
    expect(issuesOf(sequence(6, 'look: icon-top'))).toEqual([]);
    expect(issuesOf(sequence(5, 'direction: down\nlook: icon-label'))).toEqual([]);
  });

  it('puts the arrow in the still of the later step', () => {
    const project = projectOf(sequence(3));
    expect(arrowsIn(project, 0)).toEqual([]);
    expect(arrowsIn(project, 1)).toEqual(['order-placed--packed']);
    expect(arrowsIn(project, 2)).toEqual(['order-placed--packed', 'packed--on-the-truck']);
  });

  it('shows icons and sizes', () => {
    const project = projectOf('layout: sequence\nitems: Order (shopping-cart), Pack (package), Ship (truck)\nlook: icon-top\nsize: large\nsay: Order. / Pack. / Ship.');
    const { world } = stills(project).at(-1)!;
    expect(world.order!.width).toBeGreaterThan(0);
    const small = projectOf(sequence(3, 'size: small'));
    expect(stills(small).at(-1)!.world['order-placed']!.width).toBeLessThan(stills(projectOf(sequence(3, 'size: large'))).at(-1)!.world['order-placed']!.width);
  });

  it('draws no arrows with lines: no', () => {
    const project = projectOf(sequence(3, 'lines: no'));
    expect(arrowsIn(project, 2)).toEqual([]);
  });

  it('makes one step bigger', () => {
    const { world } = stills(projectOf(sequence(4, 'bigger: Packed'))).at(-1)!;
    expect(world.packed!.width).toBeGreaterThan(world['order-placed']!.width);
  });

  it('leaves the second share empty in a column of steps', () => {
    const { world } = stills(projectOf(sequence(5, 'direction: down\nwidths: 40%, 60%\nlook: icon-label'))).at(-1)!;
    const right = Math.max(...steps(5).map((step) => world[step.toLowerCase().replace(/ /g, '-')]!.x + world[step.toLowerCase().replace(/ /g, '-')]!.width));
    expect(right).toBeLessThan(96 + 0.4 * 1728 + 1);
  });

  it('keeps the arrows straight down between texts of unequal width, and with a bigger step', () => {
    for (const more of ['look: text', 'bigger: Packed']) {
      const { world } = stills(projectOf(sequence(4, `direction: down\n${more}`))).at(-1)!;
      const middles = ['order-placed', 'packed', 'on-the-truck', 'at-your-door'].map((id) => world[id]!.x + world[id]!.width / 2);
      for (const middle of middles) expect(middle).toBeCloseTo(middles[0]!, 0);
    }
  });

  it('fits five numbered steps down under a title, and six without one, with room for the arrows', () => {
    for (const [count, title] of [[5, 'title: Steps\n'], [6, '']] as const) {
      const { world } = stills(projectOf(`${title}${sequence(count, 'direction: down\nnumbers: yes')}`)).at(-1)!;
      const boxes = steps(count).map((step) => world[step.toLowerCase().replaceAll(' ', '-')]!);
      for (const [index, box] of boxes.slice(1).entries()) expect(box.y - (boxes[index]!.y + boxes[index]!.height)).toBeGreaterThanOrEqual(50 - 0.01);
    }
  });

  it('keeps a step in two key snapshots, and adds one in the middle', () => {
    const project = projectOf(sequence(3), `layout: sequence\nitems: Order placed (shopping-cart), Packed (package), Review (search), On the truck (truck)\nsay: Then a review.`);
    // The old arrow from Packed to On the truck is gone, two come.
    const last = project.story.snapshots.at(-1)!;
    expect(drawn(resolveWorldStates(project.story.elements, last.states), 'packed--review')).toBeGreaterThan(0.99);
    expect(drawn(resolveWorldStates(project.story.elements, last.states), 'review--on-the-truck')).toBeGreaterThan(0.99);
    expect(project.story.snapshots.some(({ states }) => (states['packed--on-the-truck']?.draw ?? 0) > 0.99)).toBe(true);
    expect(last.states['packed--on-the-truck']?.opacity ?? 0).toBeLessThan(0.01);
  });

  it('lets the arrows leave when a row takes the same items', () => {
    const project = projectOf(sequence(3), `layout: row\nitems: ${withIcons(3)}\nreveal: together\nsay: Now side by side.`);
    const last = project.story.snapshots.at(-1)!;
    for (const id of ['order-placed--packed', 'packed--on-the-truck']) expect(last.states[id]?.draw ?? 0, id).toBeLessThan(0.01);
  });

  it('zooms into a step and back', () => {
    const project = projectOf(sequence(3), `via: zoom into Packed\nlayout: center\nitems: Packed (package)\nsay: This one is packed.`, `via: back\nlayout: sequence\nitems: ${withIcons(3)}\nsay: And back.`);
    const first = stills(project)[0]!.world;
    const back = stills(project).at(-1)!.world;
    for (const id of ['order-placed', 'packed', 'on-the-truck']) expect(back[id]!.x).toBeCloseTo(first[id]!.x, 0);
  });

  it('says what to do when there are too many steps', () => {
    const many = Array.from({ length: 12 }, (_, index) => `Step ${index + 1}`);
    const issues = issuesOf(`layout: sequence\nitems: ${many.join(', ')}\nsay: ${many.map((step) => `${step}.`).join(' / ')}`);
    expect(issues.join(' ')).toMatch(/12 items do not fit in a sequence.*Use direction: down or a grid/);
  });

  it('wants two items, and the right number of widths', () => {
    expect(issuesOf('layout: sequence\nitems: Only\nsay: Only.')).toEqual([expect.stringContaining('sequence needs items')]);
    expect(issuesOf(sequence(3, 'widths: 50%, 50%'))).toEqual([expect.stringContaining('widths has 2 values for 3 steps')]);
    expect(issuesOf(sequence(3, 'direction: down\nwidths: 30%, 30%, 40%'))).toEqual([expect.stringContaining('widths has 3 values for 2 shares')]);
    expect(issuesOf(sequence(3, 'heights: 50%, 50%'))).toEqual([expect.stringContaining('"heights" does nothing in layout sequence')]);
    expect(issuesOf(sequence(3, 'direction: down\nheights: 50%, 50%'))).toEqual([expect.stringContaining('"heights" does nothing in layout sequence')]);
  });

  it('holds an approved sequence in a revision', () => {
    const before = specOf(sequence(3));
    const options = { notes: [], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(before, specOf(sequence(3)), options)).toEqual([]);
    expect(keptIssues(before, specOf(sequence(3, 'direction: down')), options)).toContainEqual(expect.stringContaining('is approved; return it exactly as it was (it changed: direction)'));
    expect(keptIssues(before, specOf(sequence(3, 'lines: no')), options)).toContainEqual(expect.stringContaining('it changed: lines'));
  });

  it('draws an arrow that no card crosses', () => {
    const project = projectOf(sequence(4, 'look: icon-top'));
    const { world } = stills(project).at(-1)!;
    const ids = ['order-placed', 'packed', 'on-the-truck', 'at-your-door'];
    for (let index = 1; index < ids.length; index += 1) {
      const [from, to] = [world[ids[index - 1]!]!, world[ids[index]!]!];
      expect(to.x - (from.x + from.width)).toBeGreaterThanOrEqual(80);
    }
    expect(anyStill(project, 'order-placed--packed')).toBeDefined();
  });
});

describe('what the steps carry', () => {
  const marked = (more: string): string => `layout: sequence\nitems: Order (shopping-cart, done) — on our site, Packed (package, in-progress) — in a day, Sent (truck, todo) — by noon\nreveal: together\n${more}\nsay: x`;

  it.each(['across', 'down'])('numbers the steps %s', (direction) => {
    const project = projectOf(sequence(4, `direction: ${direction}\nnumbers: yes`));
    const badges = project.story.elements.flatMap(({ content, parentId }) => (content.kind === 'chip' ? [[parentId, content.text]] : []));
    expect(badges).toEqual([['order-placed', '1'], ['packed', '2'], ['on-the-truck', '3'], ['at-your-door', '4']]);
    const { world, snapshot } = stills(project).at(-1)!;
    for (const [id] of badges) expect(world[id!]!.opacity).toBe(1);
    expect(pictureIssues(project.story.elements, snapshot, project.frame)).toEqual([]);
  });

  it.each(['direction: across', 'direction: down', 'look: icon-top\nnumbers: yes'])('shows captions and statuses, %s', (more) => {
    const project = projectOf(marked(more));
    const { elements } = project.story;
    expect(elements.filter(({ content }) => content.kind === 'text' && ['on our site', 'in a day', 'by noon'].includes(content.text))).toHaveLength(3);
    expect(elements.filter(({ content }) => content.kind === 'chip' && /[a-z]/i.test(content.text))).toHaveLength(3);
    const { snapshot } = stills(project).at(-1)!;
    expect(pictureIssues(elements, snapshot, project.frame)).toEqual([]);
    expect(arrowsIn(project, project.story.snapshots.indexOf(snapshot))).toHaveLength(2);
  });
});
