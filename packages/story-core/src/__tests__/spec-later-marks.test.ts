import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { castSpec } from '../verbs/spec-cast';
import { issuesOf, specOf } from './spec-helpers';

/** What a live run of the KL4 briefs found (KL4.fix3): faults told where the model can't change them, and looks that differ in one picture. */

const reply = (snapshots: string[], kind: 'draft' | 'revision' = 'draft') => checkSpecDraft(JSON.stringify(toDraft(specOf(...snapshots))), undefined, kind);
const drafted = (...snapshots: string[]) => reply(snapshots).spec?.scenes[0]?.snapshots ?? [];
const spotlight = (item: string, more = ''): string => `items: ${item}\nothers: dim\n${more}say: X.`;
const looksOf = (...snapshots: string[]) => castSpec(specOf(...snapshots)).pictures.flat().map(({ items }) => items.map(({ item, look }) => `${item.label} ${look}`));

describe('a caption, status or number on a box of another key snapshot', () => {
  /** kl4-10: four teams as boxes, each lit in turn with its result, and the whole grid in between. */
  const RESULTS = [['Fundraising', 'Record amount raised'], ['Programs', '30 new villages reached'], ['Volunteers', 'Doubled in size'], ['Communications', 'Launched new website']] as const;
  const gridWith = (told: number): string => {
    const cell = (index: number): string => `${RESULTS[index]?.[0]}${index < told ? ` — ${RESULTS[index]?.[1]}` : ''}`;
    return `layout: grid\nrows: ${cell(0)}, ${cell(1)} | ${cell(2)}, ${cell(3)}\ngrid: 2 columns\nsize: normal`;
  };
  const TEAMS = [`${gridWith(0)}\nlook: box\nreveal: together\nsay: Our teams.`, ...RESULTS.flatMap(([team, result], index) => [spotlight(`${team} — ${result}`, `bigger: ${team}\n`), ...(index < 3 ? [`${gridWith(index + 1)}\nlook: icon-label\nreveal: one by one`] : [])])];

  it('makes cards of the boxes in a draft', () => {
    const { ok, issues, spec } = reply(TEAMS);
    expect({ ok, issues }).toEqual({ ok: true, issues: [] });
    expect(spec?.scenes[0]?.snapshots[0]).not.toHaveProperty('look');
    expect(castSpec(spec!).pictures.flat().flatMap(({ items }) => items).every(({ drawn }) => !drawn.startsWith('box'))).toBe(true);
  });

  it('is told once per element in a revision, with the key snapshot to change', () => {
    const advice = (place: string, team: string) => `${place} (grid): "${team}" can't have a caption, as 1.1 draws it as a box; change the look in 1.1 to icon-label, or leave the caption out`;
    expect(reply(TEAMS, 'revision').issues).toEqual([advice('1.2', 'Fundraising'), advice('1.4', 'Programs'), advice('1.6', 'Volunteers'), advice('1.8', 'Communications')]);
  });

  const BOXES = 'layout: row\nlook: box\nitems: Sales, Ops\nreveal: together\nsay: A.';

  it.each([
    ['a status', spotlight('Sales (done)')],
    ['numbers', 'layout: column\nnumbers: yes\nitems: Sales, Ops\nsay: B.'],
  ])('makes cards of them for %s too', (_name, later) => {
    expect(issuesOf(BOXES, later)).toEqual([expect.stringContaining('change the look in 1.1 to icon-label')]);
    expect(reply([BOXES, later])).toMatchObject({ ok: true, issues: [] });
  });

  it('leaves boxes alone that get no mark', () => {
    expect(drafted(BOXES, spotlight('Sales'))[0]).toHaveProperty('look', 'box');
  });

  it('keeps a box with sub-items, and makes a card of the one beside it', () => {
    const holder = 'layout: row\nlook: container\nitems: Sales [Leads, Deals], Ops\nreveal: together\nsay: A.';
    const issue = '1.2 (row): "Sales" can\'t have a caption, as it is a box with sub-items in 1.1; leave the caption out';
    expect(issuesOf(holder, spotlight('Sales — big'), spotlight('Ops — small'))).toEqual([issue, '1.3 (row): "Ops" can\'t have a caption, as 1.1 draws it as a box; leave the look out in 1.1, or leave the caption out']);
    expect(reply([holder, spotlight('Sales — big')]).issues).toEqual([issue]);
    expect(reply([holder, spotlight('Ops — small')])).toMatchObject({ ok: true, issues: [] });
  });

  it('makes cards everywhere of boxes that stand beside a marked one', () => {
    expect(reply([BOXES, 'layout: row\nlook: box\nitems: Ops, Legal\nsay: B.', spotlight('Legal — cap')])).toMatchObject({ ok: true, issues: [] });
  });
});

describe('the faults of a picture that a highlight repeats', () => {
  it('are told in that picture alone', () => {
    expect(issuesOf('layout: row\nlook: icon-top\nitems: Sales (tag), Ops\nreveal: together\nsay: A.', spotlight('Sales'), spotlight('Ops'))).toEqual(['1.1 (row): "Ops" has look icon-top but no icon']);
  });

  it('name it where a highlight has no room', () => {
    const row = 'layout: row\nlook: icon-label\nitems: Security review (shield), Customer success (users), Marketing team (star), Mobile app (tag), Finance department (cash), Engineering (cog), Operations (truck)\nreveal: together\nsay: A.';
    const issues = issuesOf(row, spotlight('Mobile app'), spotlight('Mobile app', 'bigger: Mobile app\n'));
    expect(issues).toEqual([expect.stringMatching(/^1\.1 \(row\): 7 items do not fit/), expect.stringMatching(/^1\.3 \(row\): no room .* This highlight repeats 1\.1: change it there, or leave "bigger" out here$/)]);
  });

  it('name the key snapshot that gave the status', () => {
    expect(issuesOf('layout: row\nitems: Sales (tag), Ops (tag)\nreveal: together\nsay: A.', spotlight('Sales (done)'), spotlight('Ops'), spotlight('Sales (todo)'))).toEqual(['1.4: "Sales" had the status "done" in 1.2, not "todo"; a status holds for the whole story']);
  });
});

describe('several say lines for one new item', () => {
  it.each(['center', 'row', 'column'])('are one line in a draft (%s)', (layout) => {
    expect(drafted(`layout: ${layout}\nlook: stat\nitems: 14 minutes\nsay: We worked on it. / It is 14 minutes.`)[0]?.say).toEqual(['We worked on it. It is 14 minutes.']);
  });

  it('are one line beside items that stay', () => {
    expect(drafted('layout: row\nitems: Sales (tag)\nsay: A.', 'layout: row\nitems: Sales, Ops (tag)\nsay: B. / C.')[1]?.say).toEqual(['B. C.']);
  });

  it('stay apart for two new items, and for a new main with one item', () => {
    expect(drafted('layout: row\nitems: Sales (tag), Ops (tag)\nsay: A. / B.')[0]?.say).toEqual(['A.', 'B.']);
    expect(drafted('layout: sidebar\nmain: Plan (map)\nitems: Sales (tag)\nsay: A. / B.')[0]?.say).toEqual(['A.', 'B.']);
  });
});

describe('a step added to steps with the icon on top', () => {
  const steps = (items: string, more = ''): string => `layout: sequence\nitems: ${items}\n${more}reveal: together\nsay: A.`;
  const THREE = 'Write (pen), Review (search), Publish (send)';

  it.each([
    ['in the next picture', [steps(`${THREE}, Archive (archive)`)]],
    ['after a highlight', [spotlight('Review'), steps(`${THREE}, Archive (archive)`)]],
    ['beside one that stays, in a row', ['layout: row\nitems: Review, Archive (archive), Share (tag)\nreveal: together\nsay: B.']],
    ['beside a box', [steps('Review, Publish [Web, Mail], Archive (archive)')]],
  ])('looks like them %s', (_name, later) => {
    const start = _name === 'beside a box' ? steps('Write (pen), Review (search)') : steps(THREE);
    const last = looksOf(start, ...later).at(-1)!;
    expect(last).toContain('Archive icon-top');
    expect(last).not.toContainEqual(expect.stringContaining('icon-label'));
    expect(compileStoryboardSpec(specOf(start, ...later)).issues).toEqual([]);
  });

  it('is a card among cards: down, and in a row', () => {
    expect(looksOf(steps(THREE, 'direction: down\n'), steps(`${THREE}, Archive (archive)`, 'direction: down\n')).at(-1)).toContain('Archive icon-label');
    expect(looksOf('layout: row\nitems: Sales (tag)\nsay: A.', 'layout: row\nitems: Sales, Ops (tag)\nsay: B.').at(-1)).toEqual(['Sales icon-label', 'Ops icon-label']);
  });
});
