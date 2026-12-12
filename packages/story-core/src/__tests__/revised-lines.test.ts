import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { reviseStoryboardSpec, type ReviseSpecOptions } from '../verbs/revise-spec';
import { bareLabelIssues, lostTextIssues } from '../verbs/revised-lines';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(`# T\n## S\n${text}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const picture = (name: string, fields: string, ...say: string[]): string => `### Key snapshot: ${name}\n- ${fields.split(' / ').join('\n- ')}\n- say:\n${say.map((line) => `  - ${line}`).join('\n')}\n`;

/** A revision that answers with each spec in turn. */
async function revise(before: StoryboardSpec, replies: StoryboardSpec[], more: Partial<ReviseSpecOptions> = {}) {
  let sent = 0;
  const chat = async (): Promise<string> => {
    const reply = replies[Math.min(sent, replies.length - 1)] as StoryboardSpec;
    sent += 1;
    return JSON.stringify({ ...toDraft(reply), notApplied: [] });
  };
  return reviseStoryboardSpec({ spec: before, notes: [{ scene: 1, snapshot: 1, note: 'Change it.' }], guide: 'g', chat, ...more });
}

describe('sentences that gave way to bare labels', () => {
  const SAID = ['Too much paperwork comes from duplicate forms.', 'Unclear timetables come from late changes.'];
  const COLUMN = 'layout: column / look: text / items: Paperwork [Duplicate forms], Timetables [Late changes]';
  const before = spec(picture('findings', COLUMN, ...SAID));
  const bare = spec(picture('findings', 'layout: row / items: Paperwork, Timetables', 'Paperwork', 'Timetables.'));
  const message =
    '1.1: "Paperwork", "Timetables." are only labels as say lines; keep the sentences there were, word for word: "Too much paperwork comes from duplicate forms.", "Unclear timetables come from late changes.". If the note cannot be done with them, leave the key snapshot as it was and list the note in notApplied';

  it('names the labels and the sentences', () => {
    expect(bareLabelIssues(before, bare)).toEqual([message]);
  });

  it('is silent when the sentences stay, for a new element, a line that was there, and new words', () => {
    const silent = (from: string, to: string): void => expect(bareLabelIssues(spec(from), spec(to))).toEqual([]);
    silent(picture('a', COLUMN, ...SAID), picture('a', 'layout: row / items: Timetables, Paperwork', SAID[1]!, SAID[0]!));
    silent(picture('a', COLUMN, ...SAID), picture('a', 'layout: row / items: Paperwork, Rooms', SAID[0]!, 'Rooms'));
    silent(picture('a', 'layout: row / items: A, B', 'A.', 'This is what B is about.'), picture('a', 'layout: row / items: A, C', 'A.', 'And this is what C does.'));
    silent(picture('a', 'layout: row / items: A, B', 'First A.', 'Then B.'), picture('a', 'layout: row / items: A, B', 'A', 'B'));
  });

  it('is told once, also with other issues, and never on the last attempt', async () => {
    const result = await revise(before, [bare]);
    expect(result).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[message, expect.stringContaining('"Duplicate forms", "Late changes"')]] });
    const broken = spec(picture('findings', 'layout: row / items: Paperwork, Timetables', 'Paperwork', 'Timetables.', 'More.'));
    expect((await revise(before, [broken, bare])).attemptIssues).toEqual([expect.arrayContaining([message])]);
    expect(await revise(before, [bare], { maxAttempts: 1 })).toMatchObject({ ok: true, attempts: 1 });
  });
});

describe('headings, titles and captions that vanish', () => {
  const SAY = ['One.', 'Two.', 'Three.', 'Four.'];
  const TERMS = 'layout: columns / columns: Sports week | Class trip | Exams, Graduation / headers: Winter, Spring, Summer';
  const before = spec(picture('terms', TERMS, ...SAY));
  const merged = (headers: string): StoryboardSpec => spec(picture('terms', `layout: columns / columns: Sports week | Class trip, Exams, Graduation / headers: ${headers}`, ...SAY));
  const message =
    '1.1: the heading "Summer" is gone. If a note asks for that, leave it out: return the same answer again. If not, keep it: in headers, also two in one ("A and B"), or as an item above its items';
  const notes = [{ scene: 1, snapshot: 1, note: 'Put Summer under Spring.' }];

  it('names the heading of a column that moved into another (kl2-05)', () => {
    expect(lostTextIssues(before, merged('Winter, Spring'), notes)).toEqual([message]);
    expect(lostTextIssues(before, merged('Winter, Spring and Summer'), notes)).toEqual([]);
  });

  it('names a title and a caption whose items stay', () => {
    const from = spec(picture('a', 'layout: row / title: Plan / items: Ann — Lead, Bob', 'A.', 'B.'));
    const to = spec(picture('a', 'layout: grid / items: Ann, Bob', 'A.', 'B.'));
    expect(lostTextIssues(from, to, [{ scene: 1, snapshot: 1, note: 'As tiles.' }])).toEqual([expect.stringContaining('1.1: the title "Plan" is gone'), expect.stringContaining('1.1: the caption "Lead" is gone')]);
  });

  it('is silent when the note asks for it, when the items go too, for a new word, and without a note', () => {
    expect(lostTextIssues(before, merged('Winter, Spring'), [{ scene: 1, snapshot: 1, note: 'Remove the heading Summer.' }])).toEqual([]);
    expect(lostTextIssues(before, merged('Winter, Spring'), [])).toEqual([]);
    expect(lostTextIssues(before, spec(picture('terms', 'layout: columns / columns: Sports week | Class trip / headers: Winter, Spring', 'One.', 'Two.')), notes)).toEqual([]);
    expect(lostTextIssues(before, spec(picture('terms', TERMS.replace('Summer', 'Term 3'), ...SAY)), notes)).toEqual([]);
  });

  it.each(['Just the names', 'Too much text', 'The title is not needed'])('is not asked about after: %s', (text) => {
    const from = spec(picture('a', 'layout: row / title: Plan / items: Ann — Lead, Bob — Help', 'A.', 'B.'));
    const to = spec(picture('a', 'layout: row / items: Ann, Bob', 'A.', 'B.'));
    expect(lostTextIssues(from, to, [{ scene: 1, snapshot: 1, note: text }])).toEqual([]);
  });

  it('is told once, and never on the last attempt', async () => {
    expect(await revise(before, [merged('Winter, Spring')], { notes })).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[message]] });
    expect(await revise(before, [merged('Winter, Spring')], { notes, maxAttempts: 1 })).toMatchObject({ ok: true, attempts: 1 });
  });
});

describe('a note that swaps what is above and below the line of a timeline', () => {
  const SAY = ['In Q1 we finish the billing rewrite.', 'In Q2 the beta starts.'];
  const turned = picture('plan', 'layout: timeline / items: Q1 — Billing rewrite, Q2 — Beta', ...SAY);
  const right = picture('plan', 'layout: timeline / items: Billing rewrite — Q1, Beta — Q2 / bigger: Beta', ...SAY);
  const lit = (label: string): string => picture('light', `items: ${label} / others: dim`, 'This one counts most.');
  const once = { maxAttempts: 1 };

  it('passes, also with the stop renamed in a later key snapshot of the scene', async () => {
    expect(await revise(spec(turned), [spec(right)], once)).toMatchObject({ ok: true, issues: [] });
    expect(await revise(spec(turned + lit('Q2')), [spec(right + lit('Beta'))], once)).toMatchObject({ ok: true, issues: [] });
  });

  it('is refused where the stop is in an approved key snapshot or a scene without notes', async () => {
    const approved = await revise(spec(turned + lit('Q2')), [spec(right + lit('Beta'))], { ...once, approved: [{ scene: 1, snapshot: 2 }] });
    expect(approved.issues).toEqual([expect.stringContaining('"light" is approved')]);
    const elsewhere = await revise(spec(`${turned}## Two\n${lit('Q2')}`), [spec(`${right}## Two\n${lit('Beta')}`)], once);
    expect(elsewhere.issues).toEqual([expect.stringContaining('Scene 2 "Two" has no notes')]);
  });
});
