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
