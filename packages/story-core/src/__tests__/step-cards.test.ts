import { describe, expect, it } from 'vitest';
import { describeMotionIssue, motionIssues } from '../motion-lint';
import { toDraft } from '../spec-draft';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { keptIssues } from '../verbs/revise-spec';
import { castSpec } from '../verbs/spec-cast';
import { textFont } from '../verbs/children';
import { drawnWords, isDrawnSame } from '../verbs/drawn-words';
import { issuesOf, keysOf, specOf, type Shown } from './spec-helpers';

/** Steps across, or a row of four, then the same elements in another layout (KL4.fix4, KL6.fix1). */

const reply = (snapshots: string[], kind: 'draft' | 'revision' = 'draft') => checkSpecDraft(JSON.stringify(toDraft(specOf(...snapshots))), undefined, kind);
const STEPS = [['Sign up', 'user'], ['Connect your bank', 'link'], ['Pick a plan', 'star'], ['Invite the team', 'users']] as const;
const across = (more = ''): string => `layout: sequence\n${more}items: ${STEPS.map(([label, icon]) => `${label} (${icon})`).join(', ')}\nreveal: together\nsay: A.`;
const again = (fields: string, mark = ' (done)'): string => `${fields}\nitems: ${STEPS.map(([label], index) => `${label}${index < 2 || mark !== ' (done)' ? mark : ''}`).join(', ')}\nreveal: together\nsay: B.`;
const LISTS = [['column', 'layout: column'], ['sequence', 'layout: sequence\ndirection: down'], ['sidebar', 'layout: sidebar\nmain: Plan (map)']] as const;
const typeOf = (label: string, ...snapshots: string[]): number => {
  const { keys, contentOf, elements } = keysOf(...snapshots);
  const id = elements.find(({ content }) => content.kind === 'text' && content.text === label)!.id;
  const content = contentOf(id);
  return textFont(keys.at(-1)!.shown[id]!.height, content.kind === 'text' ? content.lines : undefined);
};
/** In the last key snapshot, whether the icon of an element stands beside its label. */
const isBeside = (id: string, ...snapshots: string[]): boolean => {
  const { shown } = keysOf(...snapshots).keys.at(-1)!;
  return shown[`${id}-title`]!.x > shown[`${id}-icon`]!.x + shown[`${id}-icon`]!.width * 0.9;
};

describe('steps shown again as a list', () => {
  it.each(LISTS)('have the icon beside the label, as large as on cards (%s)', (_name, list) => {
    for (const mark of [' (done)', ' — A short caption', '']) {
      expect(isBeside('pick-a-plan', across(), again(list, mark))).toBe(true);
      expect(typeOf('Pick a plan', across(), again(list, mark))).toBeGreaterThanOrEqual(0.99 * typeOf('Pick a plan', across('look: icon-label\n'), again(list, mark)));
    }
  });

  it.each(['draft', 'revision'] as const)('keep the look of the spec in a %s', (kind) => {
    const { ok, spec } = reply([across(), again('layout: column')], kind);
    expect({ ok, looks: spec?.scenes[0]?.snapshots.map(({ look }) => look) }).toEqual({ ok: true, looks: [undefined, undefined] });
  });

  it('keep the icon on top where that is written, there or before', () => {
    expect(isBeside('pick-a-plan', across('look: icon-top\n'), again('layout: column', ''))).toBe(false);
    expect(isBeside('pick-a-plan', across(), again('look: icon-top\nlayout: column', ''))).toBe(false);
    expect(issuesOf(across('look: icon-top\n'), again('layout: column'))).toEqual([expect.stringMatching(/or fewer items$/)]);
  });

  it('leave the picture before as it was', () => {
    const stillOf = (...snapshots: string[]) => keysOf(...snapshots).keys[0]!.shown;
    expect(stillOf(across(), again('layout: column', ''))).toEqual(stillOf(across()));
    expect(isDrawnSame(drawnWords(specOf(across(), again('layout: column', '')))[0], drawnWords(specOf(across()))[0])).toBe(true);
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

  const icons = FIVE.slice(0, 4).map((each) => each.split(' (')[0]!.toLowerCase());
  it.each([
    ['columns', `layout: columns\ncolumns: ${names[0]}, ${names[1]} | ${names[2]}, ${names[3]}`],
    ['compare', `layout: compare\nheaders: Old, New\ncolumns: ${names[0]}, ${names[1]} | ${names[2]}, ${names[3]}`],
    ['sides', `layout: sides\nmain: IT (server)\ncolumns: ${names[0]}, ${names[1]} | ${names[2]}, ${names[3]}`],
    ['a column', `layout: column\nitems: ${names.join(', ')}`],
    ['a column with new ones', `layout: column\nitems: ${names[0]}, ${names[1]}, Desk (monitor), Chat (message-circle)`],
  ])('has the icon beside the label in %s under a title, and labels hardly smaller than on cards', (_name, fields) => {
    const title = 'title: What we run\n';
    const now = [title + row(4), title + next(fields)];
    expect(issuesOf(...now)).toEqual([]);
    expect(typeOf('Email', ...now)).toBeGreaterThan(0.93 * typeOf('Email', title + row(4, 'look: icon-label\n'), title + next(fields)));
  });

  it.each([
    ['a card', 'layout: center\nitems: Result (star)', 'Result'],
    ['a word', 'layout: center\nlook: text\nitems: Done', 'Done'],
    ['a row', 'layout: row\nitems: Fast (zap), Safe (shield)', 'Fast'],
  ])('makes room for %s when it stays on screen, where it stands', (_name, fields, label) => {
    for (const title of ['', 'title: What we run\n']) {
      const now = [title + row(4), title + next(`${fields}\nothers: keep`)];
      expect(issuesOf(...now)).toEqual([]);
      expect(icons.every((id) => isBeside(id, ...now))).toBe(true);
      const { keys: [was, then], contentOf } = keysOf(...now);
      const middle = (shown: Shown, id: string): number => shown[id]!.x + shown[id]!.width / 2;
      for (const id of icons) expect(middle(then!.shown, id)).toBeCloseTo(middle(was!.shown, id), 3);
      const { shown } = then!;
      const word = Object.keys(shown).find((id) => { const content = contentOf(id); return content.kind === 'text' && content.text === label; })!;
      const cards = keysOf(title + row(4, 'look: icon-label\n'), title + next(`${fields}\nothers: keep`)).keys[1]!.shown;
      expect(shown[word]!.height).toBeGreaterThan(0.95 * cards[word]!.height);
    }
  });

  it('stays as it is beside what takes part of it, and when its look is written', () => {
    expect(isBeside('email', row(4), next('layout: center\nitems: VPN\nothers: keep'))).toBe(false);
    expect(isBeside('email', row(4, 'look: icon-top\n'), next('layout: center\nlook: text\nitems: Done\nothers: keep'))).toBe(false);
  });
});

describe('a row with icons on top by default, then one of its items in another look', () => {
  const LABELS = [['Plan', 'map'], ['Build', 'hammer'], ['Test', 'flask-conical'], ['Ship', 'rocket'], ['Run', 'activity']] as const;
  const first = (layout: string, count: number): string => `layout: ${layout}\nitems: ${LABELS.slice(0, count).map(([label, icon]) => `${label} (${icon})`).join(', ')}\nreveal: together\nsay: A.`;
  const then = (fields: string): string => `${fields}\nreveal: together\nsay: B.`;
  const looksOf = (...snapshots: string[]) => castSpec(specOf(...snapshots)).pictures.flat().map(({ items }) => [...new Set(items.map(({ look }) => look))]);
  const POINTS = 'Build (hammer) [Design, Code, Review]';

  it.each([
    ['alone with points', `layout: center\nitems: ${POINTS}`],
    ['after a zoom', `via: zoom into Build\nlayout: center\nitems: ${POINTS}`],
    ['two in a row with points', `layout: row\nitems: ${POINTS}, Test [Unit, Load]`],
    ['a column with points', `layout: column\nitems: ${POINTS}, Test [Unit, Load]`],
    ['compare with points', `layout: compare\nheaders: Now, Next\ncolumns: ${POINTS} | Test [Unit, Load]`],
    ['a written card', 'layout: row\nlook: icon-label\nitems: Plan, Build'],
    ['a box', 'layout: row\nlook: box\nitems: Plan, Build'],
  ])('is of cards from the start (%s)', (_name, fields) => {
    for (const [layout, count] of [['row', 4], ['row', 5], ['sequence', 3], ['tree\nmain: Team (users)', 5]] as const) {
      const snapshots = [first(layout, count), then(fields)];
      expect(issuesOf(...snapshots)).toEqual([]);
      expect(looksOf(...snapshots)[0]).toEqual(['icon-label']);
    }
  });

  it('keeps its icons on top where it need not change, or where that is written', () => {
    expect(looksOf(first('row', 4), then('layout: row\nlook: text\nitems: Plan, Build'))[0]).toEqual(['icon-top']);
    expect(looksOf(first('row', 4), then(`via: move on\nlayout: row\nitems: Desk (monitor), Chat (mail)`), then(`layout: center\nitems: Desk (monitor) [One, Two]`))[0]).toEqual(['icon-top']);
    expect(issuesOf(`look: icon-top\n${first('row', 4)}`, then(`layout: center\nitems: ${POINTS}`))).toEqual([expect.stringContaining(`"Build" is icon-top in 1.1 and can't become container`)]);
  });

  it('does not change without a word when it is approved, and the way out works', () => {
    const before = specOf(first('row', 4), then('layout: center\nitems: Build'));
    const options = { notes: [{ scene: 1, snapshot: 2, note: 'Show what it holds' }], approved: [{ scene: 1, snapshot: 1 }] };
    expect(keptIssues(before, specOf(first('row', 4), then(`layout: center\nitems: ${POINTS}`)), options)).toEqual([
      'Key snapshot 1.1 "k1" is approved with the icons over the labels, and "Build" can\'t become a box with items in 1.2 from there. Show it in 1.2 with layout sidebar, main "Build" and what it holds as items, or leave 1.2 without that and list its note in notApplied, with the reason that it needs look icon-label in 1.1, which is approved',
    ]);
    const side = specOf(first('row', 4), then('layout: sidebar\nmain: Build\nitems: Design, Code, Review'));
    expect(compileStoryboardSpec(side).issues).toEqual([]);
    expect(keptIssues(before, side, options)).toEqual([]);
  });

  it('names the same way out for an approved picture after it', () => {
    const second = then('layout: row\nitems: Plan, Build');
    const options = { notes: [{ scene: 1, snapshot: 3, note: 'Show what it holds' }], approved: [{ scene: 1, snapshot: 2 }] };
    const [issue] = keptIssues(specOf(first('row', 4), second, then('layout: center\nitems: Build')), specOf(first('row', 4), second, then(`layout: center\nitems: ${POINTS}`)), options);
    expect(issue).toContain('Key snapshot 1.2 "k2" is approved with the icons over the labels');
    expect(issue).toContain('Show it in 1.3 with layout sidebar, main "Build"');
  });

  it('is of cards when a label has no room under its icon', () => {
    const long = `layout: row\nitems: Customer onboarding steps (map), Build (hammer), Test (flask-conical), Ship (rocket)\nreveal: together\nsay: A.`;
    expect(issuesOf(long)).toEqual([]);
    expect(looksOf(long)).toEqual([['icon-label']]);
  });
});

describe('a picture that nobody speaks over, then another layout', () => {
  it.each(['', ' — Two minutes'])('does not send cards through each other (with "%s")', (caption) => {
    const row = `layout: row\nlook: icon-label\nitems: Sign up (user), Connect (link), Invite (users)`;
    const spec = specOf(`${row}\nreveal: together\nsay: A.`, 'items: Connect\nothers: dim\nsay: B.', row, `layout: column\nitems: ${['Sign up', 'Connect', 'Invite'].map((label) => label + caption).join(', ')}\nreveal: together\nsay: C.`);
    const result = compileStoryboardSpec(spec);
    if (!result.ok) throw new Error(result.issues.join('\n'));
    expect(motionIssues(result.project).map((issue) => describeMotionIssue(result.project, issue))).toEqual([]);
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
