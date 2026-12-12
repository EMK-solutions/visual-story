import { describe, expect, it, vi } from 'vitest';
import { toDraft } from '../spec-draft';
import { compileStoryboardSpec } from '../verbs/from-spec';
import { checkSpecDraft } from '../verbs/generate-spec';
import { reviseStoryboardSpec, type ReviseSpecOptions } from '../verbs/revise-spec';
import { rowCards } from '../verbs/row-cards';
import type { StoryboardSpec } from '../storyboard-spec';
import { specOf } from './spec-helpers';

const row = (look = '', items = 'Plan (map), Build (hammer), Test (flask-conical), Ship (rocket)'): string => `layout: row\n${look}items: ${items}\nreveal: together\nsay: A.`;
const CARDS = 'look: icon-label\n';
const ALONE = 'layout: center\nitems: Build\nothers: keep\nreveal: together\nsay: B.';
const LEAVE = 'layout: center\nitems: Build\nreveal: together\nsay: B.';
/** No look makes room for these. */
const TOO_MANY = `layout: sidebar\nmain: Build\nitems: ${Array.from({ length: 8 }, (_, index) => `Point ${index}`).join(', ')}\nothers: keep\nreveal: together\nsay: B.`;
const OTHER_ROW = row('', 'Desk (monitor), Chat (mail), Phone (phone), Forum (users)');
const OTHER_ALONE = ALONE.replace('Build', 'Chat');

const draft = (spec: StoryboardSpec, kind: 'draft' | 'revision' = 'draft') => checkSpecDraft(JSON.stringify(toDraft(spec)), undefined, kind);
const looksOf = (spec: StoryboardSpec | undefined) => spec?.scenes.flatMap(({ snapshots }) => snapshots.map(({ look }) => look));
const issuesOf = (spec: StoryboardSpec): readonly string[] => compileStoryboardSpec(spec).issues;

describe('a draft with too little room beside a row with icons on top by default', () => {
  it.each([
    ['center', ALONE],
    ['a sidebar', 'layout: sidebar\nmain: Build\nitems: Design, Code, Review\nothers: dim\nreveal: together\nsay: B.'],
    ['a ring', 'layout: ring\nmain: Build\nitems: Design, Code, Review\nothers: keep\nreveal: together\nsay: B.'],
  ])('gets cards in that row (%s)', (_name, later) => {
    const spec = specOf(row(), later);
    expect(issuesOf(spec)).toHaveLength(1);
    const checked = draft(spec);
    expect(checked).toMatchObject({ ok: true, issues: [] });
    expect(looksOf(checked.spec)).toEqual(['icon-label', undefined]);
    expect(checked.text).toContain('- look: icon-label');
  });

  it('gets them in each of two rows', () => {
    expect(looksOf(draft(specOf(row(), ALONE, `via: move on\n${OTHER_ROW}`, OTHER_ALONE)).spec)).toEqual(['icon-label', undefined, 'icon-label', undefined]);
  });

  it('keeps its looks where there is room, or where they are written', () => {
    expect(looksOf(draft(specOf(row(), LEAVE)).spec)).toEqual([undefined, undefined]);
    const written = draft(specOf(row('look: icon-top\n'), ALONE));
    expect(written.ok).toBe(false);
    expect(written.text).not.toContain('icon-label');
  });

  it('is told as it was when cards do not help', () => {
    const spec = specOf(row(), TOO_MANY);
    const checked = draft(spec);
    expect(checked).toMatchObject({ ok: false, issues: issuesOf(spec) });
    expect(checked.issues.length).toBeGreaterThan(0);
    expect(checked.text).not.toContain('icon-label');
  });

  it('compiles the story three times more at most', () => {
    const rows = ['', 'b', 'c', 'd', 'e'].flatMap((name) => {
      const items = ['Plan (map)', 'Build (hammer)', 'Test (flask-conical)', 'Ship (rocket)'].map((item) => item.replace(' (', `${name} (`)).join(', ');
      return [`${name ? 'via: move on\n' : ''}${row('', items)}`, ALONE.replace('Build', `Build${name}`)];
    });
    const spec = specOf(...rows);
    const tries = vi.fn(issuesOf);
    expect(rowCards(spec, issuesOf(spec), { issuesOf: tries })).toBeUndefined();
    expect(tries).toHaveBeenCalledTimes(3);
  });
});

describe('a revision with too little room beside such a row', () => {
  const before = specOf(row(), LEAVE);
  const revise = (replies: StoryboardSpec[], more: Partial<ReviseSpecOptions> = {}) => {
    let sent = 0;
    const chat = async (): Promise<string> => JSON.stringify({ ...toDraft(replies[Math.min(sent++, replies.length - 1)] as StoryboardSpec), notApplied: [] });
    return reviseStoryboardSpec({ spec: before, notes: [{ scene: 1, snapshot: 2, note: 'Keep the others on screen' }], guide: 'g', chat, ...more });
  };
  const ADVICE = 'or write look: icon-label in 1.1';

  it('is told the look that makes room, and the answer with it passes', async () => {
    const result = await revise([specOf(row(), ALONE), specOf(row(CARDS), ALONE)]);
    expect(result).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[expect.stringMatching(new RegExp(`does not fit.*; ${ADVICE}$`))]] });
  });

  it('is not told so when the row is approved', async () => {
    const result = await revise([specOf(row(), ALONE)], { approved: [{ scene: 1, snapshot: 1 }] });
    expect(result.ok).toBe(false);
    expect(result.issues.join()).toContain('does not fit');
    expect(result.issues.join()).not.toContain(ADVICE);
  });

  it('is not told so when the row is in a scene without notes', async () => {
    const inTwo = (later: string): StoryboardSpec => {
      const { scenes, ...head } = specOf(row(), later);
      const [first, second] = scenes[0]!.snapshots;
      return { ...head, scenes: [{ title: 'One', snapshots: [first!] }, { title: 'Two', snapshots: [second!] }] };
    };
    const result = await revise([inTwo(ALONE)], { spec: inTwo(LEAVE), notes: [{ scene: 2, snapshot: 1, note: 'Keep the others on screen' }] });
    expect(result.issues.join()).toContain('does not fit');
    expect(result.issues.join()).not.toContain(ADVICE);
  });

  it('is not told so when cards do not help', async () => {
    const result = await revise([specOf(row(), TOO_MANY)]);
    expect(result.issues.join()).toMatch(/not fit/);
    expect(result.issues.join()).not.toContain(ADVICE);
  });
});
