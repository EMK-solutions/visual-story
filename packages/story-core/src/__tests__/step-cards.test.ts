import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { castSpec } from '../verbs/spec-cast';
import { issuesOf, specOf } from './spec-helpers';

/** Steps across, then the same steps as a list (KL4.fix4). */

const reply = (snapshots: string[], kind: 'draft' | 'revision' = 'draft') => checkSpecDraft(JSON.stringify(toDraft(specOf(...snapshots))), undefined, kind);
const STEPS = [['Sign up', 'user'], ['Connect your bank', 'link'], ['Pick a plan', 'star'], ['Invite the team', 'users']] as const;
const across = (more = ''): string => `layout: sequence\n${more}items: ${STEPS.map(([label, icon]) => `${label} (${icon})`).join(', ')}\nreveal: together\nsay: A.`;
const again = (fields: string, mark = ' (done)'): string => `${fields}\nitems: ${STEPS.map(([label], index) => `${label}${index < 2 || mark !== ' (done)' ? mark : ''}`).join(', ')}\nreveal: together\nsay: B.`;
const LISTS = [['column', 'layout: column'], ['sequence', 'layout: sequence\ndirection: down'], ['sidebar', 'layout: sidebar\nmain: Plan (map)']] as const;
const ADVICE = /^1\.2 .* do not fit in .*, or use look icon-label in 1\.1$/;

describe('steps shown again as a list that has no room for icons on top', () => {
  it.each(LISTS)('name the look of the first picture (%s)', (_name, list) => {
    expect(issuesOf(across(), again(list))).toEqual([expect.stringMatching(ADVICE)]);
    expect(issuesOf(across(), again(list, ' — A short caption'))).toEqual([expect.stringMatching(ADVICE)]);
    expect(issuesOf(across('look: icon-label\n'), again(list))).toEqual([]);
  });

  it.each(LISTS)('are cards from the start in a draft (%s)', (_name, list) => {
    const { ok, issues, spec, text } = reply([across(), again(list)]);
    expect({ ok, issues }).toEqual({ ok: true, issues: [] });
    expect(spec?.scenes[0]?.snapshots.map(({ look }) => look)).toEqual(['icon-label', undefined]);
    expect(text).toContain('look: icon-label');
  });

  it('are refused in a revision, with the advice', () => {
    expect(reply([across(), again('layout: column')], 'revision').issues).toEqual([expect.stringMatching(ADVICE)]);
  });

  it('keep the icons on top where the list has room', () => {
    expect(reply([across(), again('layout: column', '')]).spec?.scenes[0]?.snapshots[0]?.look).toBeUndefined();
  });

  it('get no advice about a look that is written', () => {
    const snapshots = [across('look: icon-top\n'), again('layout: column')];
    expect(issuesOf(...snapshots)).toEqual([expect.stringMatching(/or fewer items$/)]);
    expect(reply(snapshots)).toMatchObject({ ok: false, issues: [expect.stringMatching(/or fewer items$/)] });
  });

  it('get no advice that does not help', () => {
    const many = Array.from({ length: 5 }, (_, index) => `Step ${index + 1}`);
    const first = `layout: sequence\nitems: ${many.map((label) => `${label} (tag)`).join(', ')}\nreveal: together\nsay: A.`;
    const list = `layout: column\nitems: ${[...many, 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'].map((label) => `${label} (done)`).join(', ')}\nreveal: together\nsay: B.`;
    const issues = issuesOf(first, list);
    expect(issues).toEqual([expect.stringMatching(/^1\.2 \(column\): 12 items do not fit/)]);
    expect(issues[0]).not.toContain('icon-label');
  });
});

describe('a row of four or five with an icon each and no look', () => {
  const FIVE = ['Email (mail)', 'Monitoring (activity)', 'VPN (lock)', 'Backups (database)', 'Helpdesk (headphones)'];
  const row = (count: number, more = ''): string => `layout: row\n${more}items: ${FIVE.slice(0, count).join(', ')}\nreveal: together\nsay: A.`;
  const looksOf = (...snapshots: string[]) => castSpec(specOf(...snapshots)).pictures.flat().map(({ items }) => [...new Set(items.map(({ look }) => look))]);
  const names = FIVE.slice(0, 4).map((each) => each.split(' (')[0]);
  const next = (fields: string): string => `${fields}\nreveal: together\nsay: B.`;

  it('has the icon over the label (kl3-02), a shorter one, one with widths and one with a look do not', () => {
    expect([4, 5].map((count) => looksOf(row(count)))).toEqual([[['icon-top']], [['icon-top']]]);
    expect(looksOf(row(3))).toEqual([['icon-label']]);
    expect(looksOf(row(4, 'look: icon-label\n'))).toEqual([['icon-label']]);
    expect(looksOf(row(4, 'widths: 40%, 20%, 20%, 20%\n'))).toEqual([['icon-label']]);
    expect(looksOf(row(4).replace(' (lock)', ''))).toEqual([['icon-label']]);
  });

  it.each([
    ['columns', `layout: columns\ncolumns: ${names[0]}, ${names[1]} | ${names[2]}, ${names[3]}`],
    ['compare', `layout: compare\nheaders: Old, New\ncolumns: ${names[0]}, ${names[1]} | ${names[2]}, ${names[3]}`],
    ['sequence', `layout: sequence\nitems: ${names.join(', ')}`],
    ['ring', `layout: ring\nmain: IT (server)\nitems: ${names.join(', ')}`],
    ['tree', `layout: tree\nmain: IT (server)\nitems: ${names.join(', ')}`],
    ['a column', `layout: column\nitems: ${names.join(', ')}`],
    ['a row with new ones', `layout: row\nitems: ${names[0]}, Desk (monitor), Chat (message-circle)`],
  ])('keeps it in %s, and what comes in matches', (_name, fields) => {
    expect(issuesOf(row(4), next(fields))).toEqual([]);
    expect(looksOf(row(4), next(fields))).toEqual([['icon-top'], ['icon-top']]);
  });

  it('is of cards from the start in a draft that lists all of them later', () => {
    const list = next(`layout: column\nitems: ${names.join(', ')}`);
    expect(reply([row(4), list]).spec?.scenes[0]?.snapshots.map(({ look }) => look)).toEqual(['icon-label', undefined]);
    expect(reply([row(4), list], 'revision').spec?.scenes[0]?.snapshots.map(({ look }) => look)).toEqual([undefined, undefined]);
    expect(reply([row(4), next(`layout: column\nitems: ${names.slice(0, 2).join(', ')}`)]).spec?.scenes[0]?.snapshots[0]?.look).toBeUndefined();
  });
});

describe('new items in a list beside one element with the icon on top', () => {
  const list = (fields: string): string => `${fields}\nitems: Sign up — Cap, Verify (check) — Cap, Import (download) — Cap, Share (tag) — Cap\nreveal: together\nsay: B.`;
  const starts = { step: 'layout: sequence\nitems: Sign up (user), Report (tag)\nreveal: together\nsay: A.', 'main of a ring': 'layout: ring\nmain: Sign up (user)\nmain-look: icon-top\nitems: One (tag), Two (tag), Three (tag)\nreveal: together\nsay: A.' };
  const cases = Object.entries(starts).flatMap(([name, start]) => LISTS.map(([list, fields]) => [name, list, start, fields] as const));

  it.each(cases)('are cards: a %s, then a %s', (_name, _list, start, fields) => {
    const spec = specOf(start, list(fields));
    expect(castSpec(spec).pictures.flat()[1]?.items.slice(1).map(({ look }) => look)).toEqual(['icon-label', 'icon-label', 'icon-label']);
    expect(compileStoryboardSpec(spec).issues).toEqual([]);
  });
});

describe('a new item in columns beside one element with the icon on top', () => {
  it.each([['sequence', 'layout: sequence\nitems: Write (pen), Review (search), Publish (send)'], ['row', 'layout: row\nlook: icon-top\nitems: Write (pen), Review (search), Publish (send)']])('has the same look, after a %s', (_name, start) => {
    const spec = specOf(`${start}\nreveal: together\nsay: A.`, 'layout: columns\ncolumns: Publish | Archive (archive)\nreveal: together\nsay: B.');
    expect(castSpec(spec).pictures[0]?.[1]?.items.map(({ look }) => look)).toEqual(['icon-top', 'icon-top']);
    expect(compileStoryboardSpec(spec).issues ?? []).toEqual([]);
  });
});
