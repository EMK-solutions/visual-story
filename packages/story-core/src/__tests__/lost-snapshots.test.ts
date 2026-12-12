import { describe, expect, it } from 'vitest';
import { specDraftSchema, toDraft } from '../spec-draft';
import { parseStoryboardSpec, type SpecKeySnapshot, type StoryboardSpec } from '../storyboard-spec';
import { lostItemIssues, lostSnapshots } from '../verbs/lost-snapshots';
import { reviseStoryboardSpec, type ReviseSpecOptions } from '../verbs/revise-spec';
import { asksForLess } from '../verbs/revised-lines';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(`# Plant update\n## Intro\n### Key snapshot: logo\n- layout: center\n- title: Line 3 upgrade\n- items: Northwind\n- look: text\n- reveal: together\n- say: Northwind and Line 3.\n## Part\n${text}`);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

const CORNER = (place: string): string => `### Key snapshot: logo corner\n- layout: grid\n- title: Line 3 upgrade\n- items: Northwind\n- at: Northwind ${place}\n- look: text\n- size: small\n- say:\n`;
const UPGRADES = '### Key snapshot: upgrades\n- layout: row\n- title: Line 3 upgrade\n- items: New press, Sensors, Safety gates\n- others: keep\n- look: text\n- say:\n  - First, the new press.\n  - Next, sensors.\n  - And safety gates.\n';
const before = spec(CORNER('bottom-right') + UPGRADES);
const dropped = spec(CORNER('top-left'));
const NOTE = 'Move the logo to the top-left corner instead of the bottom-right.';
const MESSAGE =
  'Key snapshot 2.2 "upgrades" is gone, and no note asks for that: nothing else shows "New press", "Sensors", "Safety gates" and says "First, the new press.", "Next, sensors.", "And safety gates.". Put it back, changed only as the note says';

/** A revision that answers with each spec in turn. */
async function revise(note: string, replies: StoryboardSpec[], more: Partial<ReviseSpecOptions> = {}) {
  let sent = 0;
  const chat = async (): Promise<string> => JSON.stringify({ ...toDraft(replies[Math.min(sent++, replies.length - 1)] as StoryboardSpec), notApplied: [] });
  return reviseStoryboardSpec({ spec: before, notes: [{ scene: 2, snapshot: 2, note }], guide: 'g', chat, ...more });
}

const lost = (note: string, after: StoryboardSpec, from = before, at = 2) => lostSnapshots(from, after, { notes: [{ scene: 2, snapshot: at, note }] });
const changed = (change: (snapshots: SpecKeySnapshot[]) => SpecKeySnapshot[]): StoryboardSpec => ({ ...before, scenes: before.scenes.map((scene, index) => (index === 1 ? { ...scene, snapshots: change(scene.snapshots) } : scene)) });

describe('a key snapshot that a revision leaves out', () => {
  it('is named with what went, on every attempt, and the reply that has it passes (kl2-17)', async () => {
    const moved = spec(CORNER('top-left') + UPGRADES);
    expect(await revise(NOTE, [dropped, dropped, moved], { maxAttempts: 4 })).toMatchObject({ ok: true, attempts: 3, attemptIssues: [[MESSAGE], [MESSAGE]] });
  });

  it('comes back on the last attempt, where it was, with the change of the note', async () => {
    const result = await revise(NOTE, [dropped]);
    expect(result).toMatchObject({ ok: true, attempts: 3, unchanged: false });
    expect(result.spec?.scenes[1]?.snapshots.map(({ name }) => name)).toEqual(['logo corner', 'upgrades']);
    expect(result.text).toContain('at: Northwind top-left');
    expect(result.text).toContain('  - Next, sensors.');
  });

  it('comes back also when a later key snapshot does not compile without it, and a silent return stays silent', async () => {
    const zoomed = `${UPGRADES}### Key snapshot: press\n- via: zoom into New press\n- say: It is fast.\n### Key snapshot: upgrades\n- via: back\n- say:\n`;
    const from = spec(CORNER('bottom-right') + zoomed);
    const without = { ...from, scenes: from.scenes.map((scene, at) => ({ ...scene, snapshots: scene.snapshots.filter((_, index) => at === 0 || index !== 1).map((snapshot) => (snapshot.name === 'press' ? { ...snapshot, say: ['It is faster.'] } : snapshot)) })) };
    const result = await revise(NOTE, [without], { spec: from, maxAttempts: 1, notes: [{ scene: 2, snapshot: 1, note: 'Make the logo larger.' }] });
    expect(result.spec?.scenes[1]?.snapshots.map(({ name, say }) => [name, say.length])).toEqual([['logo corner', 0], ['upgrades', 3], ['press', 1], ['upgrades', 0]]);
  });

  it('is refused on the last attempt when the revision does not pass with it', async () => {
    const result = await revise('Move the logo.', [dropped], { maxAttempts: 1, notes: [{ scene: 2, snapshot: 1, note: 'Move the logo.' }, { scene: 2, snapshot: 2, note: 'Larger.' }], chat: async () => JSON.stringify({ ...toDraft(before), scenes: toDraft(dropped).scenes, notApplied: [{ where: '2.1', partly: false, reason: 'No.' }] }) });
    expect(result).toMatchObject({ ok: false });
    expect(result.issues).toContain(MESSAGE);
  });

  it.each(['Remove this picture.', 'We don’t need this one.', 'Merge it with the picture before.', 'Make the story shorter.', 'Show the new factory instead of these.', 'Skip this.'])('may go when a note says: %s', (note) => {
    expect(lost(note, dropped)).toEqual([]);
    expect(lostSnapshots(before, dropped, { notes: [{ scene: 2, snapshot: 1, note: 'Larger.' }], feedback: note })).toEqual([]);
  });

  it('may go when a note beside it joins the two or names what it shows, and not for another element', () => {
    const beside = (note: string) => lost(note, dropped, before, 1);
    expect(beside('Combine this and the next one.')).toEqual([]);
    expect(beside('Leave out the sensors and the press.')).toEqual([]);
    expect(beside('Remove the title.')).toHaveLength(1);
    expect(beside("Don't remove the logo, only move it.")).toHaveLength(1);
  });

  it('is told once, and never on the last attempt, when the note leaves open what to change', async () => {
    expect(await revise('This picture is boring.', [dropped])).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[MESSAGE]] });
    expect((await revise('This picture is boring.', [dropped], { maxAttempts: 1 })).spec?.scenes[1]?.snapshots).toHaveLength(1);
  });

  it('is not gone when it was merged, split, moved or renamed, or had nothing of its own', () => {
    const [corner, upgrades] = before.scenes[1]!.snapshots as [SpecKeySnapshot, SpecKeySnapshot];
    const silent = (after: StoryboardSpec): void => expect(lost('Larger.', after)).toEqual([]);
    silent(changed(() => [{ ...corner, items: [...corner.items, ...upgrades.items], say: ['First comes the new press.', 'Next, the sensors.', 'And safety gates.'] }]));
    silent(changed(() => [corner, { ...upgrades, name: 'press', items: upgrades.items.slice(0, 1), say: upgrades.say.slice(0, 1) }, { ...upgrades, name: 'rest', items: upgrades.items.slice(1), say: upgrades.say.slice(1) }]));
    silent(changed(() => [upgrades, corner]));
    silent(changed(() => [corner, { ...upgrades, name: 'what is new', items: [{ label: 'Robots' }], say: ['Robots.'] }]));
    expect(lost('Larger.', changed(() => [upgrades]), before, 1)).toEqual([]);
    const again = spec(`${UPGRADES}### Key snapshot: pause\n- layout: row\n- items: Sensors\n- say:\n`);
    expect(lost('Larger.', spec(UPGRADES), again)).toEqual([]);
  });
});

describe('items of a key snapshot that stays', () => {
  const fewer = (count: number, say: string): StoryboardSpec => spec(`${CORNER('top-left')}### Key snapshot: upgrades\n- layout: row\n- items: ${['New press', 'Sensors', 'Safety gates'].slice(0, count).join(', ')}\n- look: text\n- say: ${say}\n`);
  const told = (note: string, after: StoryboardSpec): string[] => lostItemIssues(before, after, { notes: [{ scene: 2, snapshot: 2, note }] });

  it('are told once when several went with their sentences', async () => {
    const message = '2.2: "Sensors", "Safety gates" and the sentences "Next, sensors.", "And safety gates." are gone, and no note asks for that; keep them, changed only as the note says';
    expect(told('Larger.', fewer(1, 'First, the new press.'))).toContain(message);
    const result = await revise('Larger.', [fewer(1, 'First, the new press.')]);
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    expect(result.attemptIssues[0]).toContain(message);
  });

  it('may go when a note asks, one at a time, or for others', () => {
    expect(told('Only the new press.', fewer(1, 'First, the new press.'))).toEqual([]);
    expect(told('Larger.', fewer(2, 'First, the new press.'))).toEqual([]);
    expect(told('Larger.', spec(`${CORNER('top-left')}### Key snapshot: upgrades\n- layout: row\n- items: New press, Robots, Cameras\n- look: text\n- say: First, the new press.\n`))).toEqual([]);
  });
});

describe('asksForLess', () => {
  it('reads what is to go, and not what is to stay', () => {
    expect(['Drop the title', 'Fewer items', 'no icons', 'Use photos instead of them', 'Make it shorter'].map(asksForLess)).toEqual([true, true, true, true, true]);
    expect([NOTE, "Don't drop the title", 'Larger, without changing the rest', 'Only move the logo', 'Top-left instead of that corner'].map(asksForLess)).toEqual([false, false, false, false, false]);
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
