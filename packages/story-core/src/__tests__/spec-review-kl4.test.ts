import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { drawnWords, isDrawnSame } from '../verbs/drawn-words';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues, unchangedKeySnapshots } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { pictureChanges } from '../verbs/spec-compare';
import { midX, midY } from './place-helpers';
import { issuesOf, keysOf, specOf } from './spec-helpers';

/** What the review of KL4 found (KL4.fix2), a block per finding. */

const first = (...snapshots: string[]) => drawnWords(specOf(...snapshots))[0];
const kept = (before: string[], after: string[]): string[] => [...unchangedKeySnapshots(specOf(...before), specOf(...after)).keys()];

describe('1: a caption on two lines in one picture', () => {
  const plan = 'title: Our plan\nlayout: grid\nitems: Finance (tag) — CEO, Renewals (bell) — Done in two weeks, Payroll (rocket) — CEO\nsay: A. / B. / C.';
  const bigger = 'items: Renewals\nbigger: Renewals\nothers: dim\nsay: D.';
  const row = (look: string) => `layout: row\nlook: ${look}\nitems: Finance (tag) — CEO, Renewals (bell) — Done in two weeks, Payroll (rocket) — CEO\nreveal: together\nsay: A.`;

  it('has one line in the picture before it, which stays as it was', () => {
    const { keys: [before, after], contentOf } = keysOf(plan, bigger);
    const alone = keysOf(plan).keys[0]!.shown;
    for (const id of ['finance', 'finance-icon', 'finance-title', 'finance-caption', 'renewals-icon', 'renewals-title', 'payroll-title']) expect(before!.shown[id]).toEqual(alone[id]);
    expect(contentOf('renewals-caption')).toMatchObject({ lines: 2 });
    // The box is for two lines, so the type is the same, and the one line stands where it did.
    expect(midY(before!.shown['renewals-caption'])).toBeCloseTo(midY(alone['renewals-caption']));
    expect(before!.shown['renewals-caption']!.height).toBeCloseTo(alone['renewals-caption']!.height * 1.5);
    // Where it has two, the card has room for them.
    const { 'renewals-caption': caption, renewals: card } = after!.shown;
    expect(caption!.y + caption!.height).toBeLessThan(card!.y + card!.height);
    expect(kept([plan], [plan, bigger])).toEqual(['1.1']);
  });

  it.each([
    ['icon-label', 'layout: grid\nlook: icon-label\nitems: Ops (bell) — Done in two weeks, Finance (star) — Late, Sales (mail) — Done in two weeks', 'Sales'],
    ['icon-top', 'layout: sequence\nitems: Finance (bell) — Owner: Anna, Renewals (rocket) — Starts in the second quarter, Ops (star) — Done in two weeks', 'Ops'],
    ['icon-top-circle', 'layout: grid\nlook: icon-top-circle\nitems: Sales (rocket) — Starts in the second quarter, Security review (mail) — Done in two weeks, Ops (mail) — Owner: Anna', 'Ops'],
    ['text', 'layout: grid\nlook: text\nitems: Mobile app — Starts in the second quarter, Security review — Done in two weeks, Ops — Done in two weeks', 'Mobile app'],
  ])('changes no word of it (%s)', (_look, fields, lead) => {
    const before = `${fields}\nreveal: together\nsay: A.`;
    expect(isDrawnSame(first(before), first(before, `items: ${lead}\nbigger: ${lead}\nothers: dim\nsay: D.`))).toBe(true);
  });

  it('keeps its approval when its label takes two lines in the larger card of a later one', () => {
    // In the picture before the label stands on one line, from the top of its box, and its caption right under it.
    const team = 'layout: row\nlook: icon-top\nitems: Payroll (shield) — Done in two weeks, Customer success (tag) — Owner: Anna, Security review (bell) — CEO\nreveal: together\nsay: A.';
    const lead = 'items: Security review\nbigger: Security review\nothers: dim\nsay: D.';
    const [was, now] = [specOf(team), specOf(team, lead)];
    expect(isDrawnSame(drawnWords(was)[0], drawnWords(now)[0])).toBe(true);
    expect([...unchangedKeySnapshots(was, now).keys()]).toEqual(['1.1']);
    expect(keptIssues(was, now, { notes: [], approved: [{ scene: 1, snapshot: 1 }] }).filter((issue) => issue.includes('approved'))).toEqual([]);
  });

  it('costs no approval when the highlight makes nothing larger', () => {
    const plain = 'items: Renewals\nothers: dim\nsay: D.';
    for (const before of [plan, row('icon-label'), row('icon-top'), 'layout: row\nlook: stat\nitems: 12 — Hires, 37% — Growth of the year\nreveal: together\nsay: A.']) expect(kept([before], [before, before.includes('stat') ? 'items: 37%\nothers: dim\nsay: D.' : plain])).toEqual(['1.1']);
  });
});

describe('2: a status in a narrow card', () => {
  const four = 'Payments (credit-card, blocked), Search (search), Reports (chart-bar), Mobile app (smartphone)';

  it('stands under the label, at its left end', () => {
    const { keys: [key], contentOf } = keysOf(`layout: row\nlook: icon-label\nitems: ${four}\nreveal: together\nsay: A.`);
    const { payments, 'payments-flag': chip, 'payments-title': title, search, 'search-title': other } = key!.shown;
    expect(contentOf('payments')).toMatchObject({ isFlagUnder: true });
    expect(chip!.x).toBeCloseTo(title!.x);
    expect(chip!.y).toBeGreaterThan(title!.y + title!.height - 1);
    expect(chip!.y + chip!.height).toBeLessThan(payments!.y + payments!.height);
    expect(chip!.x + chip!.width).toBeLessThan(payments!.x + payments!.width);
    expect([search!.width, search!.height]).toEqual([payments!.width, payments!.height]);
    expect(other!.height).toBeCloseTo(title!.height);
  });

  it('stands under the middle of a label without an icon', () => {
    const { keys: [key] } = keysOf('layout: row\nitems: Payments (blocked), Search, Reports, Security review, Ops\nreveal: together\nsay: A.');
    expect(midX(key!.shown['payments-flag'])).toBeCloseTo(midX(key!.shown['payments-title']));
  });

  it.each(['done', 'in-progress', 'todo', 'blocked'])('fits in a row of five and a sequence of four (%s)', (status) => {
    const five = `${four.replace('blocked', status)}, Security review (shield)`;
    expect(issuesOf(`layout: row\nitems: ${five}\nreveal: together\nsay: A.`)).toEqual([]);
    expect(issuesOf(`layout: sequence\nlook: icon-label\nitems: ${four.replace('blocked', status)}\nreveal: together\nsay: A.`)).toEqual([]);
  });

  it('comes into a row that is on screen, and goes back to the right end where there is room', () => {
    const row = `layout: row\nlook: icon-label\nitems: ${four.replace(', blocked', '')}\nreveal: together\nsay: A.`;
    const { keys } = keysOf(row, `layout: row\nitems: ${four}\nsay: Blocked.`, 'layout: row\nitems: Payments, Search\nsay: Two.');
    expect(keys[0]!.shown).toEqual(keysOf(row).keys[0]!.shown);
    const isUnder = (at: number): boolean => midY(keys[at]!.shown['payments-flag']) > midY(keys[at]!.shown['payments-title']) + 1;
    expect([1, 2].map(isUnder)).toEqual([true, false]);
  });

  it('stays at the right end in the cards that had room for it', () => {
    const { contentOf } = keysOf(`layout: row\nitems: ${four.split(', Mobile')[0]}\nreveal: together\nsay: A.`);
    expect(contentOf('payments')).not.toHaveProperty('isFlagUnder');
  });
});

describe('3: what only stays on screen and has another mark now', () => {
  const columns = (leads: string) => `layout: columns\ncolumns: Leads (${leads}) | Deals (shield)\nreveal: together\nsay: A.`;
  const later = 'layout: row\nitems: Sales (tag)\nothers: dim\nsay: B.';

  it.each([
    ['status', columns('bug, todo'), columns('bug, blocked')],
    ['icon', columns('bug'), columns('user')],
    ['tone', columns('bug'), columns('bug, warning')],
    ['a new status', columns('bug'), columns('bug, blocked')],
    ['caption', columns('bug').replace('(bug)', '(bug) — 12 a day'), columns('bug').replace('(bug)', '(bug) — 20 a day')],
  ])('makes another picture of it: %s', (_name, before, after) => {
    const [was, now] = [castSpec(specOf(before, later)).pictures[0]![1]!, castSpec(specOf(after, later)).pictures[0]![1]!];
    expect(pictureChanges(was, now)).toEqual(['the elements that stay']);
    const issues = keptIssues(specOf(before, later), specOf(after, later), { notes: [{ scene: 1, snapshot: 1, note: 'Leads' }], approved: [{ scene: 1, snapshot: 2 }] });
    expect(issues).toEqual([expect.stringContaining('1.2 "k2" is approved, and a change in an earlier key snapshot changes its picture too (it changed: the elements that stay)')]);
  });

  it('says the same of a number', () => {
    const list = (numbers: string) => `layout: column\nitems: Leads (bug), Deals (shield)\n${numbers}reveal: together\nsay: A.`;
    const [was, now] = ['', 'numbers: yes\n'].map((numbers) => castSpec(specOf(list(numbers), later)).pictures[0]![1]!);
    expect(pictureChanges(was!, now!)).toEqual(['the elements that stay']);
  });
});

describe('4: a status or number where only the label or the icon shows', () => {
  const pay = (mark: string) => `items: Pay (cash${mark}), Ship (truck)\nreveal: together\nsay: A.`;
  const clash = (was: string, now: string, label = 'Pay') => `1.2: "${label}" is ${was} in 1.1 and can't become ${now} while it stays on screen; use one look for both`;

  it('is refused as text, like a caption', () => {
    expect(issuesOf(`layout: row\n${pay(', done')}`, `layout: row\nlook: text\n${pay('')}`)).toContain(clash('icon-label', 'text'));
    expect(issuesOf(`layout: row\n${pay('')}`, `layout: row\nlook: text\n${pay(', done')}`)).toContain(clash('icon-label', 'text'));
    expect(issuesOf(`layout: column\nnumbers: yes\n${pay('')}`, `layout: column\nlook: text\n${pay('')}`)).toContain(clash('icon-label', 'text', 'Ship'));
  });

  it.each([
    ['status', 'layout: row\nlook: icon\nitems: Pay (done), Ship\nsay: B.', 'flag'],
    ['caption', 'layout: row\nlook: icon\nitems: Pay — now, Ship\nsay: B.', 'caption'],
  ])('does not show before it is given, where it is given to an icon alone (%s)', (_name, icons, part) => {
    const shownIn = (...after: string[]) => keysOf(`layout: row\n${pay('')}`, icons, ...after).keys.map(({ shown }) => `pay-${part}` in shown);
    expect(shownIn()).toEqual([false, false]);
    // It shows with the next picture that has a place for it.
    expect(shownIn('layout: row\nlook: icon-label\nitems: Pay, Ship\nsay: C.')).toEqual([false, false, true]);
  });
});

describe('the messages', () => {
  it('5: names no part that comes without a line beside the real problem', () => {
    const numbered = ['layout: row\nitems: Support (users), Pay (cash)\nsay: A. / B.', 'layout: column\nitems: Support, Pay\nnumbers: yes\nsay: C.'];
    const full = 'layout: row\nlook: icon-label\nitems: Security review (shield), Customer success (users), Marketing team (star), Mobile app (tag), Finance department (cash), Engineering (cog), Operations (truck)\nreveal: together\nsay: A.';
    expect(issuesOf(...numbered, full)).toEqual([expect.stringMatching(/^1\.3 \(row\): 7 items do not fit in a row/)]);
  });

  it('6: says how two equal numbers can stand in one picture', () => {
    const stats = (items: string) => `layout: row\nlook: stat\nitems: ${items}\nreveal: together\nsay: A.`;
    expect(issuesOf(stats('12 — Hires, 12 — Leavers'))).toEqual(['1.1: "12" is listed twice; write what each one counts in its label, such as "12 leavers"']);
    expect(issuesOf(stats('12 hires, 12 leavers'))).toEqual([]);
    expect(issuesOf(stats('12, 12'))).toEqual(['1.1: "12" is listed twice; list each element once']);
  });

  it('7: passes over the layout a revision has to name for a highlight', () => {
    const draft = toDraft(specOf('layout: row\nitems: Support (users), Pay (cash)\nsay: A. / B.', 'items: Pay\nothers: dim\nsay: C.'));
    const reply = (change: object) => checkSpecDraft(JSON.stringify({ ...draft, scenes: draft.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((each, index) => (index === 1 ? { ...each, ...change } : each)) })) }), undefined, 'revision');
    expect(reply({ layout: 'column' })).toMatchObject({ ok: true, issues: [] });
    expect(reply({ layout: 'column' }).spec?.scenes[0]?.snapshots[1]).not.toHaveProperty('layout');
    // A field that can be left out is named as before.
    expect(reply({ layout: 'column', size: 'large' }).issues).toEqual(['1.2 (row): others: dim keeps every element in its place, so "size" does nothing; leave it out']);
  });

  it('7: says that a stat has no status', () => {
    expect(issuesOf('layout: row\nlook: stat\nitems: 12 (done) — Hires, 14 — Leavers\nreveal: together\nsay: A.')).toEqual(['1.1 (row): "12" is a stat and can\'t have a status; leave it out, or say it in the caption']);
  });

  it('8: says that the only element is at the largest size already', () => {
    const alone = (size: string) => issuesOf(`layout: row\nsize: ${size}\nitems: Pay (cash)\nbigger: Pay\nsay: A.`);
    expect(alone('hero')).toEqual(['1.1 (row): bigger: nothing else is on this picture, and "Pay" has the largest size already; leave "bigger" out']);
    expect(alone('large')).toEqual(['1.1 (row): bigger: nothing else is on this picture; use size for "Pay"']);
    expect(issuesOf('layout: row\nitems: Pay (cash)\nsay: A.', 'items: Pay\nbigger: Pay\nothers: dim\nsay: B.')).toContain('1.2 (row): bigger: nothing else is on this picture; leave "bigger" out');
  });

  it('are none for a highlight that makes a card with caption and status larger', () => {
    expect(compileStoryboardSpec(specOf('layout: row\nitems: Payments (credit-card, blocked) — Anna, Search (search), Reports (chart-bar), Mobile app (smartphone)\nreveal: together\nsay: A.', 'items: Payments\nbigger: Payments\nothers: dim\nsay: B.')).ok).toBe(true);
  });
});
