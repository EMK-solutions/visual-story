import { describe, expect, it } from 'vitest';
import { resolveWorldStates } from '../nesting';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { STOP_TEXT_MARGIN, towardsDot } from '../verbs/stop-card';
import { midY } from './place-helpers';
import { issuesOf, keysOf, specOf } from './spec-helpers';

/** The findings of the review of KL5 (KL5.fix2). */

const TOGETHER = 'reveal: together\nsay: A.';
const ZOOM = `via: zoom into Build\nlayout: row\nitems: Design (pen), Beta (bug)\n${TOGETHER}`;
const looksIn = (picture: number, ...snapshots: string[]): string[] => castSpec(specOf(...snapshots)).pictures.flat()[picture]!.items.map(({ look }) => look);

describe('the texts of a stop', () => {
  it('stand at one distance from the dot, whether the browser needs one line or two', () => {
    const { keys, elements, stills } = keysOf(`layout: timeline\nitems: Grand opening — 1998, First customer — 2001, First office — 2004, Hiring starts — 2007, Billing rewrite — When the first pilot ends\n${TOGETHER}`);
    const { shown } = keys[0]!;
    const world = resolveWorldStates(elements, stills.at(-1)!.states);
    const line = (id: string): number => {
      const text = elements.find((element) => element.id === id)!;
      const box = world[id]!;
      const scale = world[text.parentId!]!.height / 340;
      const side = towardsDot(elements, text);
      const half = (33.28 * 1.15 * scale) / 2;
      const margin = STOP_TEXT_MARGIN * 33.28 * scale + half;
      const y = side === 'top' ? box.y + margin : side === 'bottom' ? box.y + box.height - margin : midY(shown[id]);
      return Math.abs(y - midY(shown[`${text.parentId}-dot`]));
    };
    const texts = elements.filter(({ id, parentId, content }) => parentId && content.kind === 'text' && world[id]!.opacity > 0.01);
    expect(texts).toHaveLength(10);
    expect(new Set(texts.map((text) => towardsDot(elements, text)))).toContain('bottom');
    expect(new Set(texts.map(({ id }) => line(id).toFixed(1))).size).toBe(1);
  });
});

describe('a stop that was the title of its inside', () => {
  const PLAN = 'layout: timeline\nitems: Hire — Q1, Build, Launch — Q3';

  it('is whole again in the next timeline, without a via: back', () => {
    const { keys } = keysOf(`${PLAN}\n${TOGETHER}`, ZOOM, 'layout: timeline\nitems: Hire, Build — Q2, Launch\nreveal: together\nsay: C.');
    const [first, , third] = keys.map(({ shown }) => shown);
    expect(Object.keys(third!)).toEqual(expect.arrayContaining(['build-dot', 'build-title', 'build-caption', 'hire-dot--build-dot--line', 'build-dot--launch-dot--line']));
    // It gets its caption there, so the first timeline does not show it yet.
    expect(Object.keys(first!)).not.toContain('build-caption');
  });

  it('is whole in a row or alone too, and a title stays its words', () => {
    for (const body of ['layout: row\nitems: Build — Q2, Other', 'layout: center\nitems: Build — Q2']) {
      const { keys } = keysOf(`${PLAN}\n${TOGETHER}`, ZOOM, `${body}\nreveal: together\nsay: C.`);
      expect(Object.keys(keys[2]!.shown), body).toEqual(expect.arrayContaining(['build-dot', 'build-title', 'build-caption']));
      expect(Object.keys(keys[0]!.shown), body).not.toContain('build-caption');
      expect(Object.keys(keys[1]!.shown), body).not.toContain('build-dot');
    }
  });

  it('matches what stays in a sequence: the others come back with their icon on top', () => {
    const steps = 'layout: sequence\nitems: Hire (user), Build (hammer), Launch (rocket)';
    expect(looksIn(2, `${steps}\n${TOGETHER}`, ZOOM, 'layout: sequence\nitems: Hire, Build, Launch\nreveal: together\nsay: C.')).toEqual(['icon-top', 'icon-top', 'icon-top']);
  });
});

describe('a step that goes on among new items', () => {
  const STEPS = `layout: sequence\nitems: Plan (map), Build (hammer), Ship (truck)\n${TOGETHER}`;
  const next = (fields: string) => looksIn(1, STEPS, `${fields}\nreveal: together\nsay: B.`);

  it('is matched by them where it stands beside another list', () => {
    expect(next('layout: compare\ncolumns: Build (hammer), Test (bug) | Buy (tag), Rent (bell)')).toEqual(Array(4).fill('icon-top'));
    expect(next('layout: columns\ncolumns: Build (hammer), Test (bug) | Buy (tag)')).toEqual(Array(3).fill('icon-top'));
    expect(next('layout: grid\nitems: Build (hammer), Test (bug), Buy (tag), Rent (bell)')).toEqual(Array(4).fill('icon-top'));
  });

  it('is matched in sides too, whatever the middle looks like', () => {
    const tree = `layout: tree\nmain: Hub\nitems: Plan (map), Build (hammer), Ship (truck), Learn (book), Rest (moon)\n${TOGETHER}`;
    const sides = 'layout: sides\nmain: Hub\ncolumns: Plan (map) | Test (map), Rent (hammer)\nreveal: together\nsay: B.';
    const { items } = castSpec(specOf(tree, sides)).pictures.flat()[1]!;
    expect(items.filter(({ isMain }) => !isMain).map(({ look }) => look)).toEqual(Array(3).fill('icon-top'));
    expect(issuesOf(tree, sides)).toEqual([]);
  });

  it('does not ask two cards of room from a single list', () => {
    expect(next('layout: column\nitems: Build (hammer), Test (bug)')[1]).toBe('icon-label');
  });
});

describe('advice that works', () => {
  const tree = (people: string, look = '') => `layout: tree\nmain: Boss (user)\nitems: ${people}${look}\n${TOGETHER}`;
  const ROW = 'layout: row\nitems: A, B, C, D\nreveal: together\nsay: The team.';
  const [FOUR, FIVE] = ['A (pen), B (pen), C (pen), D (pen)', 'A (pen), B (pen), C (pen), D (pen), E (pen)'];
  const options = { notes: [{ scene: 1, snapshot: 1, note: 'Add E' }], approved: [{ scene: 1, snapshot: 2 }] };

  it('names the look to write to keep an approved picture', () => {
    const before = specOf(tree(FOUR), ROW);
    const [issue] = keptIssues(before, specOf(tree(FIVE), ROW), options);
    expect(issue).toContain('Write the old look out in it (look: icon-label), or undo the earlier change');
    // The tree above then has cards from the start.
    expect(keptIssues(before, specOf(tree(FIVE), `${ROW}\nlook: icon-label`), options)).toEqual([]);
    expect(keptIssues(before, specOf(tree(FIVE, '\nlook: icon-label'), ROW), options)).toEqual([]);
  });

  it('names the field that works for the main of a picture', () => {
    const hub = (look: string) => `layout: tree\nmain: Hub (layers)\n${look}items: A (pen), B (pen)\n${TOGETHER}`;
    const later = 'layout: sides\nmain: Hub\ncolumns: A | B\nreveal: together\nsay: Again.';
    const before = specOf(hub(''), later);
    const [issue] = keptIssues(before, specOf(hub('main-look: icon-top\n'), later), options);
    expect(issue).toContain('Write main-look: icon-label in 1.1');
    expect(keptIssues(before, specOf(hub('main-look: icon-label\n'), later), options)).toEqual([]);
  });

  it('names the zoom for a stop that is alone and large next, and only there', () => {
    const plan = `layout: timeline\nitems: Hire, Ship\n${TOGETHER}`;
    expect(issuesOf(plan, 'layout: center\nitems: Ship\nsay: B.')).toEqual([expect.stringContaining('or show it alone and large with via: zoom into Ship')]);
    expect(issuesOf(plan, 'via: zoom into Ship\nsay: B.')).toEqual([]);
    expect(issuesOf(plan, 'layout: row\nitems: Ship, Legal\nsay: B.')[0]).not.toContain('zoom');
  });

  it('names lines: no where the arrows of sides have no room', () => {
    const sides = (lines: string) => `title: Our support desk\nlayout: sides\n${lines}main: Bot (cpu)\ncolumns: Chat Messages (pen, done), Emails (pen, in-progress), Voicemails (pen, done), Letters (pen, done) | Answers (pen, done)\n${TOGETHER}`;
    expect(issuesOf(sides(''))).toEqual([expect.stringContaining('leave the arrows out with lines: no')]);
    expect(issuesOf(sides('lines: no\n'))).toEqual([]);
  });
});
