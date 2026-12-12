import { describe, expect, it } from 'vitest';
import { specDraftSchema, toDraft } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { lostItemIssues, lostSnapshotIssues, removedSnapshots, removedText } from '../verbs/lost-snapshots';
import { reviseStoryboardSpec, unchangedKeySnapshots, type ReviseSpecOptions, type RevisionNote } from '../verbs/revise-spec';
import { asksForLess, asksToMove } from '../verbs/revised-lines';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

/** A revision that answers with each spec in turn. */
async function revise(before: StoryboardSpec, notes: RevisionNote[], replies: StoryboardSpec[], more: Partial<ReviseSpecOptions> = {}) {
  let sent = 0;
  const chat = async (): Promise<string> => JSON.stringify({ ...toDraft(replies[Math.min(sent++, replies.length - 1)] as StoryboardSpec), notApplied: [] });
  return reviseStoryboardSpec({ spec: before, notes, guide: 'g', chat, ...more });
}

const note = (snapshot: number, text: string, scene = 2): RevisionNote => ({ scene, snapshot, note: text });

const CORNER = (place: string): string => `### Key snapshot: logo corner\n- layout: grid\n- title: Line 3 upgrade\n- items: Northwind\n- at: Northwind ${place}\n- look: text\n- size: small\n- say:\n`;
const UPGRADES = '### Key snapshot: upgrades\n- layout: row\n- title: Line 3 upgrade\n- items: New press, Sensors, Safety gates\n- others: keep\n- look: text\n- say:\n  - First, the new press.\n  - Next, sensors.\n  - And safety gates.\n';
const plant = (text: string): StoryboardSpec => spec(`# Plant update\n## Intro\n### Key snapshot: logo\n- layout: center\n- title: Line 3 upgrade\n- items: Northwind\n- look: text\n- reveal: together\n- say: Northwind and Line 3.\n## Part\n${text}`);
const before = plant(CORNER('bottom-right') + UPGRADES);
const dropped = plant(CORNER('top-left'));
const MOVE = 'Move the logo to the top-left corner instead of the bottom-right.';
const MESSAGE =
  'Key snapshot 2.2 "upgrades" is gone, and nothing else shows "New press", "Sensors", "Safety gates" and says "First, the new press.", "Next, sensors.", "And safety gates.". If a note or the feedback asks for that, leave it out: return the same answer again. If not, put it back, changed only as the note says';
const REMOVED = { where: '2.2', name: 'upgrades', labels: ['New press', 'Sensors', 'Safety gates'], lines: ['First, the new press.', 'Next, sensors.', 'And safety gates.'] };

describe('a key snapshot that a revision leaves out', () => {
  it('is asked about once, and the reply that has it again passes (kl2-17)', async () => {
    const moved = plant(CORNER('top-left') + UPGRADES);
    expect(await revise(before, [note(2, MOVE)], [dropped, moved])).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[MESSAGE]], removed: [] });
  });

  it('stays out when the answer is the same again, and the person is told', async () => {
    const result = await revise(before, [note(2, MOVE)], [dropped]);
    expect(result).toMatchObject({ ok: true, attempts: 2, removed: [REMOVED] });
    expect(result.removed.map(removedText)).toEqual(['Removed: 2.2 upgrades (New press, Sensors, Safety gates)']);
    expect(await revise(before, [note(2, MOVE)], [dropped], { maxAttempts: 1 })).toMatchObject({ ok: true, attempts: 1, removed: [REMOVED] });
  });

  it('is not asked about where the words ask for less, but the person is told all the same', async () => {
    expect(await revise(before, [note(2, 'Remove this picture.')], [dropped])).toMatchObject({ ok: true, attempts: 1, removed: [REMOVED] });
    expect(lostSnapshotIssues(before, dropped, { notes: [note(1, 'Larger.')], feedback: 'Make it shorter.' })).toEqual([]);
    expect(lostSnapshotIssues(before, dropped, { notes: [note(1, 'Combine this and the next one.')] })).toEqual([]);
    expect(lostSnapshotIssues(before, dropped, { notes: [note(1, 'Remove the title.')] })).toEqual([MESSAGE]);
  });

  it('is not asked about twice when another message says it', () => {
    expect(lostSnapshotIssues(before, dropped, { notes: [note(1, 'Larger.')], approved: [{ scene: 2, snapshot: 2 }] })).toEqual([]);
    expect(lostSnapshotIssues(before, dropped, { notes: [note(1, 'Larger.', 1)] })).toEqual([]);
  });

  it('is not gone when it was merged, split, moved or renamed, or had nothing of its own', () => {
    const [corner, upgrades] = before.scenes[1]!.snapshots as [SpecKeySnapshot, SpecKeySnapshot];
    const silent = (...snapshots: SpecKeySnapshot[]): void => expect(removedSnapshots(before, { ...before, scenes: [before.scenes[0]!, { ...before.scenes[1]!, snapshots }] })).toEqual([]);
    silent({ ...corner, items: [...corner.items, ...upgrades.items], say: ['First comes the new press.', 'Next, the sensors.', 'And safety gates.'] });
    silent(corner, { ...upgrades, name: 'press', items: upgrades.items.slice(0, 1), say: upgrades.say.slice(0, 1) }, { ...upgrades, name: 'rest', items: upgrades.items.slice(1), say: upgrades.say.slice(1) });
    silent(upgrades, corner);
    silent(corner, { ...upgrades, name: 'what is new', items: [{ label: 'Sensors' }], say: ['Sensors.'] });
    silent(upgrades);
  });
});

/** Ordinary notes with the right answer: the key snapshots it leaves out, or the whole new scene. */
const picture = (name: string, items: string, say: string[], layout = 'row'): string => `### Key snapshot: ${name}\n- layout: ${layout}\n- items: ${items}\n- reveal: ${say.length > 1 ? 'one by one' : 'together'}\n- say:\n${say.map((line) => `  - ${line}\n`).join('')}`;
const INTRO = picture('intro', 'Our year', ['Welcome to our year.'], 'center');
const ANNA = picture('anna', 'Anna (user)', ['Anna leads design.'], 'center');
const BOB = picture('bob', 'Bob (wrench)', ['Bob runs the workshop.'], 'center');
const NUMBERS = picture('numbers', 'Orders (package), Returns (undo)', ['Orders went up.', 'Returns went down.']);
const THANKS = picture('thanks', 'Thank you (heart)', ['Thank you all for a great year.'], 'center');
const year = (...pictures: string[]): StoryboardSpec => spec(`# Year\n## Year\n${pictures.join('')}`);
const ALL = [INTRO, ANNA, BOB, NUMBERS, THANKS];
const YEAR = year(...ALL);
const without = (...left: string[]): StoryboardSpec => year(...ALL.filter((each) => !left.includes(each)));
const BOTH = picture('anna and bob', 'Anna (user), Bob (wrench)', ['Anna leads design.', 'Bob runs the workshop.']);
const TRIO = picture('team', 'Anna (user), Bob (wrench)', ['Our design lead and our workshop lead.']);
const merged = year(INTRO, BOTH, NUMBERS, THANKS);

const ORDINARY: ReadonlyArray<readonly [at: number, answer: StoryboardSpec, removed: string[], ...notes: string[]]> = [
  [5, without(THANKS), ['1.5'], 'This is not needed', 'This can go', 'We already said this', 'End with the numbers', 'Stop after the numbers', 'Too polite', 'Nobody thanks people on a slide', 'Cut this', 'Who needs this?', 'Superfluous', 'Let us finish earlier', 'I would leave this out', 'Not relevant for our audience', 'Scrap it', 'Kill this one'],
  [1, without(INTRO), ['1.1'], 'Go straight to the numbers', 'Start directly with Anna', 'No welcome please', 'Skip the intro', 'We know this already', 'Begin with the people', 'This adds nothing', 'Dump the opening', 'An opening is a waste of time', 'Jump right in'],
  [2, without(BOB), ['1.3'], 'We can skip the next picture', 'Delete 1.3', 'Only Anna is here today', 'Bob left the company', 'Anna is enough', 'One person is enough', 'Just show Anna, not Bob'],
  [4, without(ANNA, BOB), ['1.2', '1.3'], 'Start directly with the numbers', 'Too many pictures', 'Show this right after the opening', 'The people before this are a distraction', 'Go from the welcome to this at once', 'What comes before is too long'],
  [3, merged, [], 'Move this into the picture before', 'Show Anna and Bob side by side', 'Put the two people in one picture', 'Both at the same time', 'Anna and Bob together', 'Merge it with Anna', 'Show both leads on one slide', 'I want to see them next to each other', 'Combine 1.2 and 1.3'],
  [2, year(INTRO, TRIO, NUMBERS, THANKS), ['1.2', '1.3'], 'Introduce the two leads in one sentence', 'Say less, show both', 'Sum the people up', 'One line for both is enough', 'Make it about the team, not about persons'],
];

const FEEDBACK: ReadonlyArray<readonly [answer: StoryboardSpec, feedback: string]> = [
  [without(ANNA, BOB), 'Three pictures at most'],
  [without(ANNA, BOB), 'Condense the story'],
  [without(INTRO, THANKS), 'Get to the point'],
  [without(INTRO, THANKS), 'It drags at both ends'],
  [without(BOB), 'We have thirty seconds, not fifty'],
  [without(THANKS), 'Nobody stays until the end'],
  [without(ANNA, BOB, THANKS), 'The board wants the facts'],
  [merged, 'Fewer clicks'],
  [merged, 'Half as many steps would do'],
  [without(INTRO), 'The host has welcomed them by then'],
];

describe('ordinary notes with a right answer', () => {
  const cases = ORDINARY.flatMap(([at, answer, removed, ...notes]) => notes.map((text) => [text, at, answer, removed] as const));

  it('are at least 60', () => {
    expect(cases.length + FEEDBACK.length).toBeGreaterThanOrEqual(60);
  });

  it.each(cases)('%s', async (text, at, answer, removed) => {
    const result = await revise(YEAR, [note(at, text, 1)], [answer]);
    expect(result.ok, result.issues.join('\n')).toBe(true);
    expect(result.attempts).toBeLessThanOrEqual(2);
    // The answer as it came: nothing put back beside it.
    expect(result.text).toBe(formatStoryboardSpec(answer));
    expect(result.removed.map(({ where }) => where)).toEqual(removed);
  });

  it.each(FEEDBACK)('feedback: %#', async (answer, feedback) => {
    const result = await revise(YEAR, [note(4, 'Use icons that fit.', 1)], [answer], { feedback });
    expect(result.ok, result.issues.join('\n')).toBe(true);
    expect(result.text).toBe(formatStoryboardSpec(answer));
  });
});

describe('general feedback, which is about every scene', () => {
  const scenes = (...parts: Array<readonly [title: string, ...pictures: string[]]>): StoryboardSpec => spec(`# Year\n${parts.map(([title, ...pictures]) => `## ${title}\n${pictures.join('')}`).join('')}`);
  const FULL = scenes(['Start', INTRO], ['People', ANNA, BOB], ['Results', NUMBERS, THANKS]);
  const NOTE = note(1, 'Use icons that fit.', 3);

  it.each([
    ['Three pictures at most', scenes(['Start', INTRO], ['People', ANNA], ['Results', NUMBERS]), ['2.2', '3.2']],
    ['Leave the people out', scenes(['Start', INTRO], ['Results', NUMBERS, THANKS]), ['2.1', '2.2']],
    ['Straight to business', scenes(['Results', NUMBERS]), ['1.1', '2.1', '2.2', '3.2']],
    ['One picture for the team', scenes(['Start', INTRO], ['People', BOTH], ['Results', NUMBERS, THANKS]), []],
    ['Friendlier words', scenes(['Start', INTRO.replace('Welcome to our year.', 'Hello and welcome to our year!')], ['People', ANNA, BOB], ['Results', NUMBERS, THANKS]), []],
  ] as const)('may take a key snapshot out, or change it, in a scene without notes: %s', async (feedback, answer, removed) => {
    const result = await revise(FULL, [NOTE], [answer], { feedback });
    expect(result.ok, result.issues.join('\n')).toBe(true);
    expect(result.attempts).toBeLessThanOrEqual(2);
    expect(result.text).toBe(formatStoryboardSpec(answer));
    expect(result.removed.map(({ where }) => where)).toEqual(removed);
  });

  it('never takes an approved one, and finds it in its scene when another scene is gone', async () => {
    const approved = [{ scene: 2, snapshot: 2 }, { scene: 3, snapshot: 2 }];
    const kept = scenes(['People', BOB], ['Results', NUMBERS, THANKS]);
    expect(await revise(FULL, [NOTE], [kept], { feedback: 'Shorter', approved })).toMatchObject({ ok: true, attempts: 1 });
    const result = await revise(FULL, [NOTE], [scenes(['People', ANNA], ['Results', NUMBERS, THANKS])], { feedback: 'Shorter', approved });
    expect(result).toMatchObject({ ok: false, issues: ['Key snapshot 2.2 "bob" is approved; keep it, under the same name'] });
    expect([...unchangedKeySnapshots(FULL, kept)]).toContainEqual(['2.2', { scene: 3, snapshot: 2 }]);
  });

  const start = ['Start', INTRO] as const;
  const people = ['People', ANNA, BOB] as const;
  const results = ['Results', NUMBERS, THANKS] as const;
  const twins = scenes(start, ['Our year', ANNA, BOB], ['Our year', NUMBERS, THANKS]);
  it.each([
    ['Show the facts before the people', FULL, scenes(start, results, people)],
    ['Make it one part', FULL, scenes(['Year', INTRO, ANNA, BOB, NUMBERS, THANKS])],
    ['Put the facts into the part about the people', FULL, scenes(start, ['People', ANNA, BOB, NUMBERS, THANKS])],
    ['Open with the people', FULL, scenes(people, start, results)],
    ['The numbers first, then the team', twins, scenes(start, ['Our year', NUMBERS, THANKS], ['Our year', ANNA, BOB])],
  ])('may move approved key snapshots, and so may a note: %s', async (text, from, answer) => {
    const approved = [{ scene: 2, snapshot: 1 }, { scene: 3, snapshot: 1 }, { scene: 3, snapshot: 2 }];
    for (const [notes, more] of [[[NOTE], { feedback: text }], [[note(1, text, 1)], {}]] as const) {
      const result = await revise(from, [...notes], [answer], { ...more, approved });
      expect(result, result.issues.join('\n')).toMatchObject({ ok: true, attempts: 1, removed: [] });
      const kept = [...unchangedKeySnapshots(from, answer).values()];
      for (const ref of approved) expect(kept).toContainEqual(ref);
      expect(kept).toHaveLength(5);
    }
  });

  it('may leave out a part and end with another, with an approval in the one that stays', async () => {
    const answer = scenes(start, ['Results', THANKS]);
    const result = await revise(FULL, [NOTE], [answer], { feedback: 'No people; end with the thanks', approved: [{ scene: 3, snapshot: 2 }] });
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(result.removed.map(({ where }) => where)).toEqual(['2.1', '2.2', '3.1']);
  });

  it('does not move anything that nobody asks to move', async () => {
    const swapped = scenes(start, results, people);
    expect((await revise(FULL, [NOTE], [swapped], { approved: [{ scene: 3, snapshot: 1 }] })).ok).toBe(false);
    expect((await revise(FULL, [note(1, 'Larger.', 2), note(1, 'Larger.', 3)], [swapped], { approved: [{ scene: 3, snapshot: 1 }] })).issues).toContainEqual('Key snapshot 3.1 "numbers" is approved; keep it, under the same name');
    // Asked to move, and changed on the way.
    const changed = scenes(start, ['Results', NUMBERS.replace('Orders went up.', 'Orders doubled.'), THANKS], people);
    expect((await revise(FULL, [NOTE], [changed], { feedback: 'Results before people', approved: [{ scene: 3, snapshot: 1 }] })).issues).toEqual([expect.stringMatching(/^Key snapshot 3\.1 "numbers" is approved/)]);
  });

  it.each([
    ['Move this to the end', true],
    ['Show the results before the people', true],
    ['Put this picture into the next part', true],
    ['Make it one part', true],
    ['End with the thanks', true],
    ['Move the logo to the top-left corner instead of the bottom-right', false],
    ['Make the first card larger', false],
    ['Put Build before Plan', false],
    ['Swap Plan and Build', false],
    ['Show the last item in red', false],
    ['Put the icon into the box', false],
  ])('is told from a note about items: %s', (text, expected) => {
    expect(asksToMove(text, ['Start', 'People', 'Results', 'logo'])).toBe(expected);
  });

  it.each([2, 3])('may remove one of two parts with one title (%i)', async (scene) => {
    const answer = scenes(start, scene === 2 ? ['Our year', NUMBERS, THANKS] : ['Our year', ANNA, BOB]);
    const approved = [{ scene: 5 - scene, snapshot: 1 }];
    const result = await revise(twins, [note(1, 'Remove this part', scene)], [answer], { approved });
    expect(result, result.issues.join('\n')).toMatchObject({ ok: true, attempts: 1 });
    expect(result.removed.map(({ where }) => where)).toEqual([`${scene}.1`, `${scene}.2`]);
  });

  it('is needed for that: without it a scene without notes stays as it was', async () => {
    const answer = scenes(['Start', INTRO], ['People', ANNA], ['Results', NUMBERS, THANKS]);
    expect((await revise(FULL, [NOTE], [answer])).issues).toEqual(['Scene 2 "People" has no notes; return it exactly as it was']);
  });
});

describe('the sentence of a highlight that is gone', () => {
  const OVERVIEW = picture('plans', 'Free (gift), Pro (star), Max (rocket)', ['We have three plans.']);
  const light = (label: string, line: string): string => `### Key snapshot: ${label.toLowerCase()}\n- items: ${label}\n- others: dim\n- say: ${line}\n`;
  const [free, pro, max] = [light('Free', 'Free costs nothing.'), light('Pro', 'Pro costs ten a month.'), light('Max', 'Max costs thirty a month.')];
  const plans = year(OVERVIEW, free, pro, max);

  it.each([
    ['as it was', max],
    ['in other words', light('Max', 'Max costs you thirty a month.')],
  ])('is told although the one that stays is a near twin (%s)', (_name, twin) => {
    expect(removedSnapshots(plans, year(OVERVIEW, free, twin))).toEqual([{ where: '1.3', name: 'pro', labels: [], lines: ['Pro costs ten a month.'] }]);
  });

  it('is not gone when one sentence says both', () => {
    expect(removedSnapshots(plans, year(OVERVIEW, free, light('Pro', 'Pro costs ten a month and Max costs thirty a month.')))).toEqual([]);
  });
});

describe('items of a key snapshot that stays', () => {
  const fewer = (count: number): StoryboardSpec => plant(`${CORNER('top-left')}### Key snapshot: upgrades\n- layout: row\n- items: ${['New press', 'Sensors', 'Safety gates'].slice(0, count).join(', ')}\n- look: text\n- say: First, the new press.\n`);
  const told = (text: string, after: StoryboardSpec): string[] => lostItemIssues(before, after, { notes: [note(2, text)] });

  it('are asked about once when several went with their sentences', async () => {
    const message = '2.2: "Sensors", "Safety gates" and the sentences "Next, sensors.", "And safety gates." are gone. If a note or the feedback asks for that, leave them out: return the same answer again. If not, keep them, changed only as the note says';
    expect(told('Larger.', fewer(1))).toEqual([message]);
    const result = await revise(before, [note(2, 'Larger.')], [fewer(1)]);
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    expect(result.attemptIssues[0]).toContain(message);
  });

  it('may go when a note asks, one at a time, or for others', () => {
    expect(told('Only the new press.', fewer(1))).toEqual([]);
    expect(told('Larger.', fewer(2))).toEqual([]);
    expect(told('Larger.', plant(`${CORNER('top-left')}### Key snapshot: upgrades\n- layout: row\n- items: New press, Robots, Cameras\n- look: text\n- say: First, the new press.\n`))).toEqual([]);
  });
});

describe('asksForLess', () => {
  it('reads what is to go, and not what is to stay', () => {
    expect(['Drop the title', 'Fewer items', 'no icons', 'Use photos instead of them', 'Make it shorter', 'Just the names', 'Too much text', 'The title is not needed', 'This can go.'].map(asksForLess)).not.toContain(false);
    expect([MOVE, "Don't drop the title", 'Larger, without changing the rest', 'Only move the logo', 'Top-left instead of that corner', 'This can go to the left'].map(asksForLess)).not.toContain(true);
  });
});

describe('the number of key snapshots in a scene', () => {
  it('is enough for an overview, four parts and a way back from each (kl4-10)', () => {
    const draft = toDraft(before);
    const [first] = draft.scenes[1]!.snapshots;
    const withCount = (length: number) => specDraftSchema.safeParse({ ...draft, scenes: [{ title: 'Teams', snapshots: Array.from({ length }, () => first) }] }).success;
    expect([9, 12, 13].map(withCount)).toEqual([true, true, false]);
  });
});
