import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { reviseStoryboardSpec, type NotApplied, type ReviseSpecOptions } from '../verbs/revise-spec';

/** A key snapshot whose notes are refused, but that the reply changed all the same. */

function parse(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const picture = (name: string, fields: string, ...say: string[]): string => `### Key snapshot: ${name}\n- ${fields.split(' / ').join('\n- ')}\n- say:\n${say.map((line) => `  - ${line}`).join('\n')}\n`;
const spec = (...pictures: string[]): StoryboardSpec => parse(`# T\n## S\n${pictures.join('')}`);
const refuse = (where: string, partly = false): NotApplied => ({ where, partly, reason: 'The spec has no field for it.' });
const note = (snapshot: number) => ({ scene: 1, snapshot, note: 'Change it.' });

const revise = (before: StoryboardSpec, reply: StoryboardSpec, notApplied: NotApplied[], more: Partial<ReviseSpecOptions> = {}) =>
  reviseStoryboardSpec({ spec: before, notes: [note(1)], guide: 'g', maxAttempts: 1, chat: async () => JSON.stringify({ ...toDraft(reply), notApplied }), ...more });

const TEAM = picture('team', 'layout: row / items: Ann (user), Bob (user)', 'Ann leads the team.', 'Bob builds it.');
const TEAM_DOWN = picture('team', 'layout: column / items: Ann (user), Bob (user)', 'Ann leads the team.', 'Bob builds it.');
const PLAN = picture('plan', 'layout: row / items: Design (pen), Launch (rocket)', 'First we design it.', 'Then we launch it.');
const PLAN_DOWN = picture('plan', 'layout: column / items: Design (pen), Launch (rocket)', 'First we design it.', 'Then we launch it.');
const CHANGED = expect.stringContaining('changed, but its note is in notApplied');

describe('a key snapshot whose note is refused', () => {
  it('goes back to what it was, with its say lines (the last attempt of kl5-13)', async () => {
    const head = '# Teacher Survey\nStyle: sober · Length: 50 s\n\n## Survey findings\n### Key snapshot: three findings\n';
    const before = parse(
      `${head}- layout: column\n- items: Paperwork overload [Duplicate forms, Unread weekly reports], Unclear timetables [Late changes, No shared calendar], Not enough planning time [Covering for absent colleagues]\n- look: text · reveal: one by one\n- say:\n  - Too much paperwork comes from duplicate forms and weekly reports nobody reads.\n  - Unclear timetables come from late changes and having no shared calendar.\n  - There isn't enough planning time because teachers cover for absent colleagues.\n`,
    );
    const reply = parse(
      `${head}- layout: grid\n- rows: Paperwork overload, Duplicate forms; unread weekly reports | Unclear timetables, Late changes; no shared calendar | Not enough planning time, Covering for absent colleagues\n- grid: 2 columns\n- look: text · reveal: one by one\n- say:\n  - Paperwork overload\n  - Duplicate forms; unread weekly reports\n  - Unclear timetables\n  - Late changes; no shared calendar\n  - Not enough planning time\n  - Covering for absent colleagues\n`,
    );
    const reason = { where: '1.1', partly: false, reason: 'The sentences cannot be shared out over six items.' };
    const result = await revise(before, reply, [reason]);
    expect(result).toMatchObject({ ok: true, unchanged: true, issues: [], notApplied: [reason], text: formatStoryboardSpec(before) });
  });

  it('goes back also when the reply does not compile because of it', async () => {
    const broken = picture('team', 'layout: row / items: Ann (user), Bob (user)', 'Ann.', 'Bob.', 'Both.');
    expect(await revise(spec(TEAM, PLAN), spec(broken, PLAN), [refuse('1.1')])).toMatchObject({ ok: true, unchanged: true });
  });

  it('is told first, and goes back only on the last attempt', async () => {
    const before = spec(TEAM, PLAN);
    const result = await revise(before, spec(TEAM_DOWN, PLAN), [refuse('1.1')], { maxAttempts: 2 });
    expect(result).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[CHANGED]], unchanged: true });
  });

  it('leaves a neighbour as its own note changed it', async () => {
    const result = await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN_DOWN), [refuse('1.1')], { notes: [note(1), note(2)] });
    expect(result).toMatchObject({ ok: true, unchanged: false, text: formatStoryboardSpec(spec(TEAM, PLAN_DOWN)) });
  });

  it('keeps its change when one of two notes was carried out, or a part of one', async () => {
    const twice = { notes: [note(1), { ...note(1), note: 'And this.' }] };
    const changed = formatStoryboardSpec(spec(TEAM_DOWN, PLAN));
    expect(await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN), [refuse('1.1')], twice)).toMatchObject({ ok: true, text: changed });
    expect(await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN), [refuse('1.1', true)])).toMatchObject({ ok: true, text: changed });
    // Two refusals of one note and a part of it: not certain, so it is told.
    expect((await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN), [refuse('1.1'), refuse('1.1', true)])).issues).toEqual([CHANGED]);
  });

  it('keeps its change when another picture has the look from it, where a note asks for that look', async () => {
    const list = picture('list', 'layout: column / items: Ann, Bob', 'The two of them.');
    const icons = TEAM.replace('- say', '- look: icon-top\n- say');
    const both = { notes: [note(1), note(2)] };
    expect((await revise(spec(TEAM, list), spec(icons, list), [refuse('1.1')], both)).issues).toEqual([CHANGED]);
  });

  it('is told with two notes on it, as two refusals may be two parts of one of them', async () => {
    const twice = { notes: [note(1), { ...note(1), note: 'Make Ann blink, slowly.' }] };
    expect((await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN), [refuse('1.1'), refuse('1.1')], twice)).issues).toEqual([CHANGED]);
  });

  it('is told as before with general feedback, and comes back when it was removed', async () => {
    expect((await revise(spec(TEAM, PLAN), spec(TEAM_DOWN, PLAN), [refuse('1.1')], { feedback: 'Lists go down.' })).issues).toEqual([CHANGED]);
    expect(await revise(spec(TEAM, PLAN), spec(PLAN), [refuse('1.1')])).toMatchObject({ ok: true, unchanged: true });
  });

  it('is told when its old picture no longer fits the rest', async () => {
    const again = (who: string) => picture('lead', `layout: center / items: ${who} (user)`, `${who} decides.`);
    // The note on the first picture renames Ann, so the old second one would bring in somebody new.
    const result = await revise(spec(TEAM, again('Ann')), spec(TEAM.replaceAll('Ann', 'Eve'), again('Eve')), [refuse('1.2')], { notes: [note(1), note(2)] });
    expect(result).toMatchObject({ ok: false, issues: [expect.stringContaining('1.2 changed, but its note is in notApplied')] });
  });
});
