import { describe, expect, it } from 'vitest';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { toDraft } from '../spec-draft';
import { generateStoryboardSpec } from '../verbs/generate-spec';
import { draftHints } from '../verbs/spec-hints';
import { reviseStoryboardSpec } from '../verbs/revise-spec';

/** A spec of key snapshots, each its fields joined by " / " and its say lines. */
function specOf(...pictures: Array<[fields: string, ...say: string[]]>): StoryboardSpec {
  const body = pictures.map(([fields, ...say]) => `### Key snapshot: overview\n${fields.split(' / ').map((line) => `- ${line}`).join('\n')}\n- say:\n${say.map((line) => `  - ${line}`).join('\n')}`);
  const parsed = parseStoryboardSpec(`# T\n## S\n${body.join('\n')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const hints = (...pictures: Array<[string, ...string[]]>): string[] => draftHints(specOf(...pictures));
const ROW = 'layout: row / reveal: one-by-one';

describe('words that then stand beside cards', () => {
  const alone: [string, string] = ['layout: center / items: Donors', 'Donors start it all.'];
  const among = (fields: string): [string, string] => [`${fields} / reveal: together`, 'And these go with them.'];

  it('names the look and both key snapshots, where that works', () => {
    const told = ['1.2: "Donors" stands as words beside cards; write look "icon-label" in both 1.1 and 1.2'];
    for (const fields of ['layout: cycle / items: Donors, Programs, Stories', 'layout: row / items: Donors, Programs', 'layout: tree / main: Hub / items: Donors, Programs', 'layout: columns / columns: Donors, Programs | Stories']) {
      expect(hints(alone, among(fields)), fields).toEqual(told);
      const look = `${fields} / look: icon-label`;
      expect(hints([`${alone[0]} / look: icon-label`, alone[1]], among(look)), look).toEqual([]);
    }
  });

  it('is silent where all are words, a look is written, or the words are the title', () => {
    expect(hints(alone, among('layout: row / look: text / items: Donors, Programs'))).toEqual([]);
    expect(hints(alone, among('layout: row / title: Donors / items: Programs, Stories'))).toEqual([]);
    expect(hints(alone, among('layout: center / items: Donors'))).toEqual([]);
  });
});

describe('the same sentence on several say lines', () => {
  it('names the lines, whatever the case and spaces', () => {
    expect(hints([`${ROW} / items: A (box), B (box), C (box)`, 'It does a lot.', 'it  does a LOT.', ' It does a lot. '])).toEqual(['1.1: say lines 1 to 3 are the same sentence; write what is said about each item']);
    expect(hints([`${ROW} / items: A (box), B (box), C (box)`, 'It does a lot.', 'And more.', 'It does a lot.'])).toEqual(['1.1: say lines 1 and 3 are the same sentence; write what is said about each item']);
  });

  it('is silent for different lines, two key snapshots with one line each, a short cue and a picture after back', () => {
    expect(hints([`${ROW} / items: A (box), B (box)`, 'First one.', 'Second one.'])).toEqual([]);
    expect(hints(['layout: center / items: A (box)', 'It does a lot.'], ['layout: center / items: B (box)', 'It does a lot.'])).toEqual([]);
    expect(hints([`${ROW} / items: A (box), B (box)`, 'Next.', 'Next.'])).toEqual([]);
    expect(hints(['layout: row / reveal: together / items: A (box), B (box)', 'The whole picture again.'], ['via: back / look: icon-label', 'Same thing again here.', 'Same thing again here.'])).toEqual([]);
  });
});

describe('one item with an icon among items without, or the reverse', () => {
  const items = (list: string) => [`layout: row / reveal: together / items: ${list}`, 'All of them.'] as [string, string];

  it('names the odd one', () => {
    expect(hints(items('Growth (trending-up), Cost, Risk'))).toEqual(['1.1: only "Growth" has an icon; give every item one, or none']);
    expect(hints(items('Growth (trending-up), Cost (coins), Risk'))).toEqual(['1.1: only "Risk" has no icon; give every item one, or none']);
  });

  it('is silent for all or none, two items, two with and two without, and the looks that need no icon', () => {
    expect(hints(items('Growth (trending-up), Cost (coins), Risk (shield)'), items('A, B, C'))).toEqual([]);
    expect(hints(items('Growth (trending-up), Cost'))).toEqual([]);
    expect(hints(items('A (box), B (box), C, D'))).toEqual([]);
    for (const look of ['text', 'box', 'stat']) expect(hints([`layout: row / reveal: together / look: ${look} / items: 1 (box), 2, 3`, 'All.'])).toEqual([]);
  });

  it('is silent where one item is picked out with others: dim', () => {
    expect(hints(['layout: row / reveal: together / items: Growth (trending-up), Cost, Risk', 'All.'], ['layout: row / reveal: together / others: dim / items: Growth (trending-up), Cost, Risk', 'Look at growth.'])).toEqual(['1.1: only "Growth" has an icon; give every item one, or none']);
  });
});

describe('a brief that asks for each in turn', () => {
  const team: [string, ...string[]] = ['layout: grid / reveal: together / items: Funds, Programs, Helpers, News', 'Four teams.'];
  const lit = (label: string): [string, ...string[]] => [`items: ${label} / others: dim`, `About ${label}.`];
  const BRIEF = 'Show four teams, then go through them one at a time. Make the one I talk about stand out, then let it go back before the next one.';
  const told = (brief: string, ...pictures: Array<[string, ...string[]]>): string[] => draftHints(specOf(...pictures), brief);

  it.each([BRIEF, 'Show four teams. Highlight each in turn.', 'Show four teams, then highlight the four teams one by one.', 'Spotlight every team.'])('names the ones left out: %s', (brief) => {
    expect(told(brief, team, lit('Funds'))).toEqual(['1.2: only "Funds" stands out, and the brief asks for each in turn; add a key snapshot like it for "Programs", "Helpers", "News"']);
  });

  it.each([
    'Show the four teams one at a time. Highlight Funds.',
    'Highlight Funds, then show the other three in turn.',
    'Each team appears alone. Funds should stand out before the next scene.',
    "Highlight each team's best number.",
    'Do not highlight every team, only Funds.',
  ])('is silent for a brief that may mean one: %s', (brief) => {
    expect(told(brief, team, lit('Funds'))).toEqual([]);
  });

  it('is silent when more than one stands out, none does, or only two are there', () => {
    expect(told(BRIEF, team, lit('Funds'), lit('Programs'))).toEqual([]);
    expect(told(BRIEF, team)).toEqual([]);
    expect(told(BRIEF, ['layout: row / reveal: together / items: Funds, News', 'Two teams.'], lit('Funds'))).toEqual([]);
  });
});

describe('in the loop that drafts a spec', () => {
  const odd = specOf(['layout: row / reveal: together / items: Growth (trending-up), Cost, Risk', 'Three things.']);
  const reply = JSON.stringify(toDraft(odd));

  const run = async (maxAttempts?: number) => {
    const asked: string[] = [];
    const result = await generateStoryboardSpec({
      brief: 'Growth, cost and risk, each with an icon.',
      guide: 'g',
      ...(maxAttempts ? { maxAttempts } : {}),
      chat: async (messages) => {
        asked.push(messages.at(-1)?.content ?? '');
        return reply;
      },
    });
    return { result, asked };
  };

  it('tells a hint once, and takes the same answer on attempt 2', async () => {
    const { result, asked } = await run();
    expect(result).toMatchObject({ ok: true, attempts: 2, issues: [] });
    expect(result.attemptIssues).toEqual([['1.1: only "Growth" has an icon; give every item one, or none']]);
    expect(asked[1]).toContain('only "Growth" has an icon');
    expect(asked).toHaveLength(2);
  });

  it('never refuses a draft that has only a hint when there is no second attempt', async () => {
    expect(await run(1)).toMatchObject({ result: { ok: true, attempts: 1, attemptIssues: [] } });
  });

  it('gives a revision none', async () => {
    const result = await reviseStoryboardSpec({ spec: odd, notes: [{ scene: 1, snapshot: 1, note: 'Make it clearer.' }], guide: 'g', chat: async () => reply });
    // It is refused for changing nothing, which is not a hint; no attempt hears of the icon.
    expect([...result.attemptIssues.flat(), ...result.issues].join('\n')).not.toContain('has an icon');
  });
});
