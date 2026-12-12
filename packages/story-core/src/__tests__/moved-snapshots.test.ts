import { describe, expect, it } from 'vitest';
import { toDraft } from '../spec-draft';
import { formatStoryboardSpec, parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import { movedText } from '../verbs/moved-snapshots';
import { keptIssues, reviseStoryboardSpec, unchangedKeySnapshots, type KeySnapshotRef, type ReviseSpecOptions, type RevisionNote } from '../verbs/revise-spec';

type Part = readonly [title: string, ...pictures: string[]];

function story(...parts: Part[]): StoryboardSpec {
  const parsed = parseStoryboardSpec(`# Desk\n${parts.map(([title, ...pictures]) => `## ${title}\n${pictures.join('')}`).join('')}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const picture = (name: string, items: string, say: string, more = ''): string => `### Key snapshot: ${name}\n- layout: row\n- items: ${items}\n${more}- reveal: together\n- say: ${say}\n`;
const INTRO = picture('intro', 'Our support desk', 'Welcome to our desk.');
const DESK = picture('desk', 'Chat (mail), Phone (phone)', 'We answer chats and calls.');
const PRICES = picture('prices', 'Basic (gift), Pro (star)', 'There are two plans.');
const FACTS = picture('facts', 'Nine agents (users), Two offices (building)', 'Nine agents work in two offices.');
const CONTACT = picture('contact', 'Write to us (send)', 'Write to us any time.');

const START: Part = ['Start', INTRO];
const SERVICES: Part = ['Services', DESK, PRICES];
const FULL = story(START, SERVICES, ['Facts', FACTS]);
const FIRST = story(['Facts', FACTS], START, SERVICES);
const IN_START = story(['Start', FACTS, INTRO], SERVICES);
const BEFORE = story(START, ['Facts', FACTS], SERVICES);
const IN_SERVICES = story(START, ['Services', DESK, PRICES, FACTS]);
const TOGETHER = story(START, ['Services and facts', DESK, PRICES, FACTS]);
const ONE = story(['Our desk', INTRO, DESK, PRICES, FACTS]);
const LONG = story(SERVICES, ['Facts', FACTS], ['End', CONTACT]);
const LAST = story(SERVICES, ['End', CONTACT], ['Facts', FACTS]);
const PRICES_LAST = story(START, ['Services', DESK], ['Facts', FACTS, PRICES]);
const SHORT = story(START, SERVICES);
const PRICES_ALONE = story(START, ['Services', DESK], ['Prices', PRICES]);
const SERVICES_FIRST = story(SERVICES, START, ['Facts', FACTS]);

/** Ordinary notes, where they stand, and the right answer. */
const WORDINGS: ReadonlyArray<readonly [from: StoryboardSpec, at: readonly [scene: number, snapshot: number], answer: StoryboardSpec, ...notes: string[]]> = [
  [FULL, [3, 1], FIRST, 'This should come first', 'This goes first', 'Move this to the top', 'Put this first', 'Start with this', 'Open with this', 'Show this at the very beginning', 'Lead with this', 'I want to see this before anything else', 'Begin here', 'This is our strongest point, so it opens the story', 'Facts first', 'Up front, please', 'Right at the start', 'This is the hook', 'People need to know this at once'],
  [FULL, [3, 1], IN_START, 'This belongs in the introduction', 'Put this in part 1, before the welcome', 'Say this before you welcome them', 'Make this part of the start', 'This is how the first part should begin'],
  [FULL, [3, 1], BEFORE, 'Move this up', 'One earlier', 'Show this before the services', 'This should come before the services', 'Swap this with the services', 'Facts before services', 'Services after this', 'The services can wait', 'Tell them who we are, then what we do', 'Right after the welcome', 'This comes too late', 'A bit sooner', 'Earlier please', 'Not at the end', 'Second, not third', 'Exchange parts 2 and 3', 'The other way round: this, then the services'],
  [FULL, [3, 1], IN_SERVICES, 'Put this in the services part', 'This belongs to part 2', 'Join this with the services', 'This is a service too', 'Add this to the services', 'This needs no part of its own', 'Same chapter as the services', 'Move this into the part before', 'Make it the end of part 2', 'Attach it to the prices', 'It should follow the prices without a break', 'File this under services'],
  [FULL, [3, 1], TOGETHER, 'Put parts 2 and 3 together', 'Merge the last two parts', 'Services and facts are one topic', 'Two parts are enough', 'One part for both'],
  [FULL, [1, 1], ONE, 'Make it one part', 'No chapters please', 'Everything in a single scene', 'We do not need parts for four pictures'],
  [LONG, [2, 1], LAST, 'Move this to the end', 'This should be the last thing they see', 'End with this', 'Close with this', 'Put it after the contact', 'Finish on this', 'Later', 'This can wait until the end', 'Save this for last', 'Move this down', 'Our address first, then this'],
  [FULL, [2, 2], PRICES_LAST, 'Prices at the end', 'Talk about money last', 'Move this to the facts', 'This belongs with the facts', 'Nobody wants to see prices before they know us', 'Put this after the facts', 'Keep this for the last part'],
  [SHORT, [2, 2], PRICES_ALONE, 'This deserves its own part', 'Make this a part of its own', 'Split the prices off', 'Prices are not a service', 'A separate chapter for this'],
  [FULL, [1, 1], SERVICES_FIRST, 'Start with the services', 'Show the services before this', 'Services first', 'This can come after the services', 'Say what we do before you say hello', 'Welcome them later'],
];

const CASES = WORDINGS.flatMap(([from, at, answer, ...notes]) => notes.map((text) => [text, from, at, answer] as const));

const noteAt = ([scene, snapshot]: readonly [number, number], note: string): RevisionNote => ({ scene, snapshot, note });
const everyRef = (spec: StoryboardSpec): KeySnapshotRef[] => spec.scenes.flatMap(({ snapshots }, scene) => snapshots.map((_, index) => ({ scene: scene + 1, snapshot: index + 1 })));

/** A revision that answers with each spec in turn. */
async function revise(before: StoryboardSpec, notes: RevisionNote[], replies: StoryboardSpec[], more: Partial<ReviseSpecOptions> = {}) {
  let sent = 0;
  const chat = async (): Promise<string> => JSON.stringify({ ...toDraft(replies[Math.min(sent++, replies.length - 1)] as StoryboardSpec), notApplied: [] });
  return reviseStoryboardSpec({ spec: before, notes, guide: 'g', chat, ...more });
}

describe('ordinary notes that move a key snapshot', () => {
  it('are at least 80', () => {
    expect(new Set(CASES.map(([text]) => text)).size).toBeGreaterThanOrEqual(80);
  });

  it.each(CASES)('%s', async (text, from, at, answer) => {
    for (const approved of [[], everyRef(from)]) {
      const result = await revise(from, [noteAt(at, text)], [answer], { approved });
      expect(result.ok, result.issues.join('\n')).toBe(true);
      expect(result.attempts).toBeLessThanOrEqual(2);
      expect(result.text).toBe(formatStoryboardSpec(answer));
      expect(result.removed).toEqual([]);
      // Asked about and listed, or neither.
      expect(result.moved.length > 0).toBe(result.attempts === 2);
      expect([...unchangedKeySnapshots(from, answer).values()]).toHaveLength(everyRef(from).length);
      // No word of the note is needed, and none on the last attempt.
      expect((await revise(from, [noteAt(at, text)], [answer], { approved, maxAttempts: 1 })).ok).toBe(true);
    }
  });

  it.each([
    ['This should come first', [3, 1], FIRST],
    ['This goes first', [3, 1], FIRST],
    ['Move this to the top', [3, 1], FIRST],
    ['Move this up', [3, 1], BEFORE],
    ['Put this in the services part', [3, 1], IN_SERVICES],
    ['This belongs to part 2', [3, 1], IN_SERVICES],
    ['Join this with the services', [3, 1], IN_SERVICES],
    ['Put parts 2 and 3 together', [3, 1], TOGETHER],
    ['Show the services before this', [1, 1], SERVICES_FIRST],
  ] as const)('need no question where the words are clear: %s', async (text, at, answer) => {
    expect(await revise(FULL, [noteAt(at, text)], [answer])).toMatchObject({ ok: true, attempts: 1, moved: [] });
  });

  it('may change the one they are about on the way, not an approved one, nor another scene', async () => {
    const changed = story(['Facts', FACTS.replace('Nine agents work', 'Our nine agents work')], START, SERVICES);
    const note = [noteAt([3, 1], 'Put this first, and say "our"')];
    expect(await revise(FULL, note, [changed])).toMatchObject({ ok: true, attempts: 1, removed: [], moved: [] });
    expect((await revise(FULL, note, [changed], { approved: [{ scene: 3, snapshot: 1 }] })).issues).toEqual(['Key snapshot 3.1 "facts" is approved; return it exactly as it was (it changed: say)']);
    const other = story(['Facts', FACTS], START, ['Services', DESK.replace('We answer', 'We take'), PRICES]);
    expect((await revise(FULL, note, [other])).issues).toEqual(['Scene 2 "Services" has no notes; return it exactly as it was']);
  });

  it('bring nothing new into a scene without notes, and leave its title', () => {
    const request = { notes: [noteAt([3, 1], 'Put this in the services part')] };
    const told = ['Scene 2 "Services" has no notes; return it exactly as it was'];
    expect(keptIssues(FULL, story(START, ['Services', DESK, PRICES, FACTS, CONTACT]), request)).toEqual(told);
    expect(keptIssues(FULL, story(START, ['What we do', DESK, PRICES], ['Facts', FACTS]), request)).toEqual(told);
    expect(keptIssues(FULL, story(START, ['Services', DESK, FACTS]), request)).toEqual(told);
  });
});

describe('an order nobody asks for', () => {
  const SWAPPED = BEFORE;
  const MESSAGE = 'These key snapshots changed places: 3.1 "facts" is now 2.1. If a note asks for that, leave them there: return the same answer again. If not, put them back, changed only as the notes say';
  const MOVED = [{ where: '3.1', name: 'facts', to: '2.1' }];

  it.each(['Larger', 'Make the first picture larger', 'Use other icons'])('is asked about once, and the person is told: %s', async (text) => {
    const result = await revise(FULL, [noteAt([1, 1], text)], [SWAPPED], { approved: [{ scene: 3, snapshot: 1 }] });
    expect(result).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[MESSAGE]], moved: MOVED });
    expect(result.moved.map(movedText)).toEqual(['Moved: 3.1 facts is now 2.1']);
    expect(await revise(FULL, [noteAt([1, 1], text)], [SWAPPED, story(['Start', INTRO.replace('row', 'row\n- size: large')], SERVICES, ['Facts', FACTS])])).toMatchObject({ ok: true, attempts: 2, moved: [] });
    expect(await revise(FULL, [noteAt([1, 1], text)], [SWAPPED], { maxAttempts: 1 })).toMatchObject({ ok: true, attempts: 1, moved: MOVED });
  });

  it('is told beside one that is asked for, and within a scene', async () => {
    const result = await revise(FULL, [noteAt([3, 1], 'This goes first')], [story(['Facts', FACTS], START, ['Services', PRICES, DESK])]);
    expect(result).toMatchObject({ ok: true, attempts: 2, moved: [{ where: '2.2', name: 'prices', to: '3.1' }] });
  });

  it('is accepted at once with general feedback, and told unless that asks for it', async () => {
    const note = [noteAt([1, 1], 'Larger')];
    expect(await revise(FULL, note, [SWAPPED], { feedback: 'Friendlier words' })).toMatchObject({ ok: true, attempts: 1, moved: MOVED });
    expect(await revise(FULL, note, [SWAPPED], { feedback: 'Facts before services' })).toMatchObject({ ok: true, attempts: 1, moved: [] });
  });

  it('is not what a scene that is gone or added does to the numbers', async () => {
    expect(await revise(FULL, [noteAt([1, 1], 'Remove this')], [story(SERVICES, ['Facts', FACTS])])).toMatchObject({ ok: true, attempts: 1, moved: [] });
    expect((await revise(FULL, [noteAt([1, 1], 'Add how to reach us')], [story(['Start', INTRO, CONTACT], SERVICES, ['Facts', FACTS])])).moved).toEqual([]);
  });
});

describe('scenes that a move makes hard to tell apart', () => {
  it('have equal titles', async () => {
    const twins = story(START, ['Our desk', DESK, PRICES], ['Our desk', FACTS]);
    const answer = story(START, ['Our desk', FACTS], ['Our desk', DESK, PRICES]);
    expect(await revise(twins, [noteAt([3, 1], 'Move this up')], [answer], { approved: everyRef(twins) })).toMatchObject({ ok: true, attempts: 1, moved: [] });
    expect((await revise(twins, [noteAt([1, 1], 'Larger')], [answer])).moved).toEqual([{ where: '3.1', name: 'facts', to: '2.1' }]);
  });

  it('get empty, and go away', async () => {
    const reply = toDraft(FULL);
    const [start, services, facts] = reply.scenes as [(typeof reply.scenes)[number], (typeof reply.scenes)[number], (typeof reply.scenes)[number]];
    const scenes = [start, { ...services, snapshots: [...services.snapshots, ...facts.snapshots] }, { ...facts, snapshots: [] }];
    const result = await reviseStoryboardSpec({ spec: FULL, notes: [noteAt([3, 1], 'This belongs to part 2')], guide: 'g', chat: async () => JSON.stringify({ ...reply, scenes, notApplied: [] }) });
    expect(result).toMatchObject({ ok: true, attempts: 1, removed: [], moved: [] });
    expect(result.text).toBe(formatStoryboardSpec(IN_SERVICES));
  });
});

describe('an approved key snapshot whose picture changes by the move', () => {
  it('is refused', async () => {
    // Without a look of its own it has the one its items got in the picture before it.
    const again = picture('again', 'Chat, Phone, Forum', 'And there is a forum.');
    const plainDesk = picture('desk', 'Chat, Phone', 'We answer chats and calls.', '- look: text\n');
    const before = story(['Services', plainDesk, again], ['Facts', FACTS]);
    const after = story(['Services', again, plainDesk.replace('- look: text\n', '')], ['Facts', FACTS]);
    const note = [noteAt([1, 2], 'Put this first')];
    const free = await revise(before, note, [after]);
    expect(free.ok, free.issues.join('\n')).toBe(true);
    const result = await revise(before, note, [after], { approved: [{ scene: 1, snapshot: 2 }] });
    expect(result.ok).toBe(false);
    expect(result.issues.join()).toContain('Key snapshot 1.2 "again" is approved');
  });
});
