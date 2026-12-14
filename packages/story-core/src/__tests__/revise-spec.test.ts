import { describe, expect, it } from 'vitest';
import { MEDIA_LIBRARY_SPEC } from '../fixtures/specs';
import { toDraft, type DraftBodyItem, type DraftSnapshot, type SpecDraft } from '../spec-draft';
import { parseStoryboardSpec, type StoryboardSpec } from '../storyboard-spec';
import type { ChatMessage } from '../verbs/generate';
import { withOldLines } from '../verbs/revised-lines';
import { reviseStoryboardSpec, revisionRequest, unchangedKeySnapshots, type RevisionNote } from '../verbs/revise-spec';

function spec(text: string): StoryboardSpec {
  const parsed = parseStoryboardSpec(text);
  if (!parsed.ok) throw new Error(parsed.issues.join('\n'));
  return parsed.spec;
}

type Draft = SpecDraft & { notApplied?: unknown };

const original = spec(MEDIA_LIBRARY_SPEC);
const draft = () => JSON.parse(JSON.stringify(toDraft(original))) as Draft;

/** A chat that answers with each reply in turn and keeps what it was sent. */
function scripted(...replies: Draft[]) {
  const sent: ChatMessage[][] = [];
  const chat = async (messages: ChatMessage[]) => {
    sent.push(messages);
    return JSON.stringify(replies[Math.min(sent.length - 1, replies.length - 1)]);
  };
  return { chat, sent };
}

const NOTE = { scene: 1, snapshot: 2, line: 'It spots faces in photos and videos.', note: 'Show the capabilities all at once' };

describe('reviseStoryboardSpec', () => {
  it('reports the notes the model could not carry out, and accepts an unchanged spec that says why', async () => {
    const reply = { ...draft(), notApplied: [{ where: '1.2', partly: false, reason: 'The spec has no field for a label below the icon.' }] };
    const { chat, sent } = scripted(reply);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1, unchanged: true });
    expect(result.notApplied).toEqual([{ where: '1.2', partly: false, reason: 'The spec has no field for a label below the icon.' }]);
    expect(sent[0]![1]!.content).toContain('list it in notApplied');
  });

  it('sends back an unchanged spec that gives no reason', async () => {
    const changed = draft();
    changed.scenes[0]!.snapshots[1]!.size = 'normal';
    const { chat, sent } = scripted({ ...draft(), notApplied: [] } as Draft, changed);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2, unchanged: false, notApplied: [] });
    expect(sent[1]!.at(-1)!.content).toContain('Nothing changed. Apply each note, or list it in notApplied');
  });

  it('sends the notes, what to keep and the spec as JSON, and accepts a revision that keeps them', async () => {
    const revised = draft();
    Object.assign(revised.scenes[0]!.snapshots[1]!, { reveal: 'together', say: ['It spots faces, finds assets, analyses them and pulls out data.'] });
    const { chat, sent } = scripted(revised);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], approved: [{ scene: 1, snapshot: 1 }], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(result.text).toContain('reveal: together');
    const request = sent[0]![1]!.content;
    expect(request).toContain('- 1.2 (line: "It spots faces in photos and videos."): Show the capabilities all at once');
    expect(request).toContain('approved key snapshots: 1.1;');
    expect(request).toContain('scenes without notes: 2.');
    expect(request).toContain('"via":"zoom-into","zoomInto":"Face detection","layout":"sidebar"');
  });

  it('sends back a revision that changes an approved key snapshot or a scene without notes', async () => {
    const wrong = draft();
    wrong.scenes[0]!.snapshots[0]!.size = 'large';
    wrong.scenes[1]!.title = 'Faces';
    const right = draft();
    right.scenes[0]!.snapshots[1]!.size = 'normal';
    // Writing out a default (the one item of a center is hero-sized, nothing has lines) is not a change.
    Object.assign(right.scenes[0]!.snapshots[0]!, { size: 'hero', others: 'leave', lines: false });
    const { chat, sent } = scripted(wrong, right);
    const result = await reviseStoryboardSpec({ spec: original, notes: [NOTE], approved: [{ scene: 1, snapshot: 1 }], guide: 'GUIDE', chat });
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    const pushback = sent[1]!.at(-1)!.content;
    expect(pushback).toContain('Scene 2 "Face detection" has no notes; return it exactly as it was');
    expect(pushback).toContain('Key snapshot 1.1 "intro" is approved; return it exactly as it was (it changed: size)');
  });

  it('refuses notes on a key snapshot the spec does not have, without calling the model', async () => {
    const { chat, sent } = scripted(draft());
    const result = await reviseStoryboardSpec({ spec: original, notes: [{ scene: 3, snapshot: 1, note: 'x' }], guide: 'G', chat });
    expect(result).toMatchObject({ ok: false, attempts: 0 });
    expect(result.issues).toEqual(['Key snapshot 3.1 is not in the spec']);
    expect(sent).toHaveLength(0);
  });
});

describe('notes and notApplied', () => {
  const refused = { where: '1.2', partly: false, reason: 'No field for it.' };
  const partly = { ...refused, partly: true };
  const run = async (notes: RevisionNote[], ...replies: Draft[]) => reviseStoryboardSpec({ spec: original, notes, guide: 'G', chat: scripted(...replies).chat, maxAttempts: replies.length });
  const reply = (notApplied: unknown[], change: Partial<DraftSnapshot> = {}): Draft => {
    const next = draft();
    Object.assign(next.scenes[0]!.snapshots[1]!, change);
    return { ...next, notApplied };
  };

  it('sends back a key snapshot that changed although its note is refused, when the feedback may ask for it, and keeps the issues of each attempt', async () => {
    const told = (...replies: Draft[]) => reviseStoryboardSpec({ spec: original, notes: [NOTE], feedback: 'Calmer, please.', guide: 'G', chat: scripted(...replies).chat, maxAttempts: replies.length });
    const message = '1.2 changed, but its note is in notApplied. Undo the change, or remove the entry, or set partly to true and name the part that is missing';
    const result = await told(reply([refused], { size: 'normal' }), reply([partly], { size: 'normal' }));
    expect(result).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[message]], notApplied: [partly] });
    expect(await told(reply([refused], { size: 'normal' }))).toMatchObject({ ok: false, issues: [message], attemptIssues: [[message]] });
  });

  it('takes partly with a change, and refuses it without one', async () => {
    expect(await run([NOTE], reply([partly], { size: 'normal' }))).toMatchObject({ ok: true, attemptIssues: [] });
    expect((await run([NOTE], reply([partly]))).issues).toEqual(['1.2 did not change, but its note is in notApplied with partly true. Carry out the part that can be done, or set partly to false']);
  });

  it('passes one note carried out and one refused on the same key snapshot', async () => {
    const other = { ...NOTE, step: 2, note: 'Make it blink' };
    expect(await run([NOTE, other], reply([{ ...refused, where: '1.2b' }], { size: 'normal' }))).toMatchObject({ ok: true });
    expect(await run([NOTE, other], reply([refused, { ...refused, where: '1.2b' }], { size: 'normal' }))).toMatchObject({ ok: false });
  });

  it('sends back an element pulled into the items from an approved key snapshot', async () => {
    const logo = spec(`# T
## S
### Key snapshot: logo
- layout: grid
- items: Northwind
- at: Northwind bottom-right
- look: text · size: small
- say: Northwind.
### Key snapshot: upgrades
- layout: row
- items: New press, Sensors
- others: keep · look: text
- say:
  - A new press.
  - Sensors.
`);
    const notes = [{ scene: 1, snapshot: 2, note: 'Move the logo to the top-left corner' }];
    const revise = async (approved: boolean, notApplied: unknown[], change: Partial<DraftSnapshot>) => {
      const next = toDraft(logo);
      Object.assign(next.scenes[0]!.snapshots[1]!, change);
      return reviseStoryboardSpec({ spec: logo, notes, approved: approved ? [{ scene: 1, snapshot: 1 }] : [], guide: 'G', chat: scripted({ ...next, notApplied }).chat });
    };
    const pulled = { items: ['Northwind', 'New press', 'Sensors'].map((label) => ({ label })) };
    const message = '1.2: "Northwind" stays from 1.1, which is approved, and listing it here moves it in among the items. If the note asks for that, return the same answer again. Otherwise take it out and list the note in notApplied, with the reason that 1.1 is approved';
    // A hint, as a note may ask for it: the same answer again stands.
    expect(await revise(true, [], pulled)).toMatchObject({ ok: true, attempts: 2, attemptIssues: [[message]] });
    expect(await revise(false, [], pulled)).toMatchObject({ ok: true, attempts: 1 });
    expect(await revise(true, [], { title: [{ label: 'Northwind' }] })).toMatchObject({ ok: true });
    expect(await revise(true, [{ ...refused, reason: '1.1 is approved.' }], {})).toMatchObject({ ok: true, unchanged: true });
  });

  it('reads an entry without partly as refused', async () => {
    expect((await run([NOTE], reply([{ where: '1.2', reason: 'No field for it.' }]))).notApplied).toEqual([refused]);
  });
});

describe('a revision by one field', () => {
  const four = spec(`# T
## S
### Key snapshot: teams
- layout: columns
- title: Our teams
- columns: Sales (coins) | Support (headphones) | Product (box), Alerts (bell)
- say:
  - Sales sells.
  - Support helps.
  - Product builds.
  - Alerts warn.
`);
  const revise = (change: Partial<DraftSnapshot>, from = four) => {
    const next = toDraft(from);
    Object.assign(next.scenes[0]!.snapshots[0]!, change);
    return reviseStoryboardSpec({ spec: from, notes: [{ scene: 1, snapshot: 1, note: 'x' }], guide: 'G', chat: scripted({ ...next, notApplied: [] }).chat, maxAttempts: 1 });
  };
  const [sales, support, product, alerts] = ['Sales', 'Support', 'Product', 'Alerts'].map((label) => ({ label, icon: 'star' }));
  const grid = spec(`# T
## S
### Key snapshot: teams
- layout: grid
- items: Sales (star), Support (star), Product (star), Alerts (star)
- at: Sales top-left, Support top-right, Product bottom-left, Alerts bottom-right
- say:
  - Sales sells.
  - Support helps.
  - Product builds.
  - Alerts warn.
`);
  const lines = four.scenes[0]!.snapshots[0]!.say;

  it('sends back items in a new order with the old lines, and takes them with moved lines', async () => {
    const items = [alerts!, sales!, support!, product!];
    expect((await revise({ items, at: null }, grid)).issues).toEqual(['1.1: the items changed order but the say lines did not; line 1 is spoken when "Alerts" appears']);
    expect(await revise({ items, at: null, say: [lines[3]!, ...lines.slice(0, 3)] }, grid)).toMatchObject({ ok: true });
    expect(await revise({ items, at: null, reveal: 'together', say: ['All of them.'] }, grid)).toMatchObject({ ok: true });
  });

  it('takes the lines along when boxes with one line each change order', async () => {
    const boxes = spec('# T\n## S\n### Key snapshot: plan\n- columns: Now [A, B] | Next [C, D]\n- say:\n  - Now.\n  - Next.\n');
    const columns = [...toDraft(boxes).scenes[0]!.snapshots[0]!.columns!].reverse();
    expect((await revise({ columns }, boxes)).issues).toEqual(['1.1: the items changed order but the say lines did not; line 1 is spoken when "Next" appears']);
    expect(await revise({ columns, say: ['Next.', 'Now.'] }, boxes)).toMatchObject({ ok: true });
  });

  it('takes new cells without a new order', async () => {
    const at = [{ label: 'Sales', cell: 'bottom-right' as const }, { label: 'Support', cell: 'top-right' as const }, { label: 'Product', cell: 'bottom-left' as const }, { label: 'Alerts', cell: 'top-left' as const }];
    const result = await revise({ at }, grid);
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(result.spec?.scenes[0]?.snapshots[0]).toMatchObject({ at, say: lines });
  });

  it('keeps the say lines when three columns become two', async () => {
    const result = await revise({ columns: [[sales!, support!], [product!, alerts!]] });
    expect(result).toMatchObject({ ok: true, unchanged: false });
    expect(result.spec?.scenes[0]?.snapshots[0]?.say).toEqual(lines);
  });

  it.each<[string, Partial<DraftSnapshot>, StoryboardSpec]>([
    ['title', { title: [] }, four],
    ['widths', { widths: [25, 25, 50] }, four],
    ['rows', { layout: 'grid', title: [], items: [], at: null, rows: [[sales!, support!], [product!, alerts!]] }, grid],
    ['others', { others: 'keep' }, four],
  ])('carries out a note on %s', async (field, change, from) => {
    const result = await revise(change, from);
    expect(result.issues).toEqual([]);
    expect(result).toMatchObject({ ok: true, unchanged: false });
    const changed = result.spec!.scenes[0]!.snapshots[0]!;
    if (field === 'title') expect(changed.title).toBeUndefined();
    else expect(changed[field as 'widths']).toBeDefined();
    expect(changed.say).toEqual(lines);
  });
});

describe('a revision of camera moves', () => {
  const PLAN = `# T
## S
### Key snapshot: overview
- layout: columns
- columns: Sales (coins) [Online, Shops] | Support (headphones)
- say:
  - Sales sells.
  - Support helps.
### Key snapshot: sales
- via: zoom into Sales
- layout: row
- items: Leads (star), Deals (flag)
- say:
  - A closer look at sales.
  - First leads.
  - Then deals.
### Key snapshot: again
- via: back
- say: And that is the whole plan.
`;
  const plan = spec(PLAN);
  const ref = (snapshot: number) => ({ scene: 1, snapshot });
  /** A revision that changes the key snapshots by their place, answered once. */
  const revise = (noted: number, approved: number[], changes: Record<number, Partial<DraftSnapshot>>) => {
    const next = toDraft(plan);
    for (const [at, change] of Object.entries(changes)) Object.assign(next.scenes[0]!.snapshots[Number(at) - 1]!, change);
    return reviseStoryboardSpec({ spec: plan, notes: [{ ...ref(noted), note: 'x' }], approved: approved.map(ref), guide: 'G', chat: scripted({ ...next, notApplied: [] }).chat, maxAttempts: 1 });
  };
  const overview = toDraft(plan).scenes[0]!.snapshots[0]!;

  it('lets an approved back change with its overview, and asks for a new review of it', async () => {
    const result = await revise(1, [3], { 1: { widths: [70, 30] } });
    expect(result).toMatchObject({ ok: true, issues: [] });
    expect([...unchangedKeySnapshots(plan, result.spec!).keys()]).toEqual(['1.2']);
  });

  it('keeps an approved overview when the back that shows it gets its own content', async () => {
    const result = await revise(3, [1, 2], { 3: { layout: 'columns', columns: overview.columns!, widths: [70, 30] } });
    expect(result).toMatchObject({ ok: true, issues: [] });
    expect([...unchangedKeySnapshots(plan, result.spec!).keys()]).toEqual(['1.1', '1.2']);
    expect((await revise(3, [1], { 1: { widths: [70, 30] } })).issues).toEqual(['Key snapshot 1.1 "overview" is approved; return it exactly as it was (it changed: widths)']);
  });

  it('keeps an approved overview when the zoomed picture after it changes', async () => {
    const result = await revise(2, [1, 3], { 2: { layout: 'column', look: 'text' } });
    expect(result).toMatchObject({ ok: true, issues: [] });
    expect([...unchangedKeySnapshots(plan, result.spec!).keys()]).toEqual(['1.1', '1.3']);
  });

  it('refuses another via where nothing asked for it', async () => {
    const result = await revise(1, [2], { 1: { size: 'large' }, 2: { via: 'move-on', zoomInto: null } });
    // The zoom shows its element as the title, so without it that is gone too.
    expect(result.issues).toEqual(['Key snapshot 1.2 "sales" is approved; return it exactly as it was (it changed: title, via)']);
    const scenes = spec(`${PLAN}## Next\n### Key snapshot: next\n- via: move on\n- items: Goals\n- say: Goals.\n`);
    const changed = toDraft(scenes);
    changed.scenes[1]!.snapshots[0]!.via = null;
    const reply = await reviseStoryboardSpec({ spec: scenes, notes: [{ ...ref(1), note: 'x' }], guide: 'G', chat: scripted({ ...changed, notApplied: [] }).chat, maxAttempts: 1 });
    expect(reply.issues).toEqual(['Scene 2 "Next" has no notes; return it exactly as it was']);
  });

  it('takes an item to another column with its sub-items and its line', async () => {
    const [[sales], [support]] = overview.columns as [[DraftBodyItem], [DraftBodyItem]];
    const columns = [[support], [sales]];
    expect((await revise(1, [2], { 1: { columns } })).issues).toEqual(['1.1: the items changed order but the say lines did not; line 1 is spoken when "Support" appears']);
    expect(await revise(1, [2], { 1: { columns, say: ['Support helps.', 'Sales sells.'] } })).toMatchObject({ ok: true, issues: [] });
  });

  it('names the line after the one of the zoom when its items change order', async () => {
    const items = [...toDraft(plan).scenes[0]!.snapshots[1]!.items].reverse();
    expect((await revise(2, [1], { 2: { items } })).issues).toEqual(['1.2: the items changed order but the say lines did not; line 2 is spoken when "Deals" appears']);
  });
});

describe('unchangedKeySnapshots', () => {
  it('finds the key snapshots a revision kept, also when one moved', () => {
    const changed = spec(MEDIA_LIBRARY_SPEC.replace('- size: large\n', '- size: normal\n'));
    const kept = unchangedKeySnapshots(original, changed);
    expect([...kept.keys()]).toEqual(['1.1', '2.1']);
    expect(kept.get('2.1')).toEqual({ scene: 2, snapshot: 1 });
  });
});

describe('line breaks in say lines', () => {
  const LINE = 'It spots faces in photos and videos.';
  const CONTINUED = `${LINE}\nEven from the side.`;
  const SENTENCE = 'A line break inside a say line means that the picture stays while the next part is said.';
  const continued = spec(MEDIA_LIBRARY_SPEC.replace(LINE, `${LINE}\n  + Even from the side.`));
  const replyWith = (change: Partial<DraftSnapshot> = {}): Draft => {
    const next = JSON.parse(JSON.stringify(toDraft(continued))) as Draft;
    Object.assign(next.scenes[0]!.snapshots[1]!, change);
    return next;
  };

  it('are accepted and kept in an answer, and the request asks to keep them', async () => {
    const { chat, sent } = scripted(replyWith({ size: 'normal' }));
    const result = await reviseStoryboardSpec({ spec: continued, notes: [NOTE], guide: 'G', chat });
    expect(result).toMatchObject({ ok: true, attempts: 1, unchanged: false });
    expect(result.spec?.scenes[0]?.snapshots[1]?.say).toContain(CONTINUED);
    expect(result.text).toContain(`  - ${LINE}\n  + Even from the side.\n`);
    expect(sent[0]![1]!.content).toContain(`${SENTENCE} Keep these breaks where they are, unless a note asks for another picture there.`);
  });

  it('add only that sentence to the request', () => {
    const options = { notes: [NOTE] };
    const plain = revisionRequest(original, options);
    expect(plain).not.toContain('line break');
    const rows = revisionRequest(continued, options).split('\n');
    const others = rows.filter((row) => !row.startsWith(SENTENCE));
    expect(rows).toHaveLength(others.length + 1);
    expect(others.join('\n').replace(JSON.stringify(CONTINUED), JSON.stringify(LINE))).toBe(plain);
  });

  it('come back when an answer drops them, also in an approved picture', async () => {
    const reply = replyWith({ say: continued.scenes[0]!.snapshots[1]!.say.map((line) => line.replace('\n', ' ')) });
    reply.scenes[0]!.snapshots[0]!.size = 'large';
    const { chat } = scripted(reply);
    const result = await reviseStoryboardSpec({ spec: continued, notes: [{ scene: 1, snapshot: 1, note: 'Larger' }], approved: [{ scene: 1, snapshot: 2 }], guide: 'G', chat, maxAttempts: 1 });
    expect(result).toMatchObject({ ok: true, unchanged: false });
    expect(result.spec?.scenes[0]?.snapshots[1]?.say).toEqual(continued.scenes[0]!.snapshots[1]!.say);
  });

  it('come back before the length of a line is checked', async () => {
    const parts = ['x'.repeat(200), 'y'.repeat(200)];
    const long = spec(MEDIA_LIBRARY_SPEC.replace(LINE, parts.join('\n  + ')));
    const reply = JSON.parse(JSON.stringify(toDraft(long))) as Draft;
    const picture = reply.scenes[0]!.snapshots[1]!;
    Object.assign(picture, { size: 'normal', say: picture.say.map((line) => line.replace('\n', ' ')) });
    const result = await reviseStoryboardSpec({ spec: long, notes: [NOTE], guide: 'G', chat: scripted(reply).chat, maxAttempts: 1 });
    expect(result).toMatchObject({ ok: true });
    expect(result.spec?.scenes[0]?.snapshots[1]?.say).toContain(parts.join('\n'));
  });

  it('stay away from a line with other words', async () => {
    const say = continued.scenes[0]!.snapshots[1]!.say.map((line) => line.replace('\nEven', ' Also'));
    const result = await reviseStoryboardSpec({ spec: continued, notes: [NOTE], guide: 'G', chat: scripted(replyWith({ say })).chat, maxAttempts: 1 });
    expect(result.spec?.scenes[0]?.snapshots[1]?.say).toContain(`${LINE} Also from the side.`);
  });

  it('come from the key snapshot of the same name when two have the same words', () => {
    const twice: StoryboardSpec = { ...continued, scenes: continued.scenes.map((scene) => ({ ...scene, snapshots: scene.snapshots.map((each, index) => ({ ...each, name: `p${index}`, say: [index === 0 ? 'One. Two.' : 'One.\nTwo.'] })) })) };
    const replied = { scenes: [{ snapshots: [{ name: 'p1', say: ['One. Two.'] }, { name: 'p0', say: ['One.  Two.'] }, { name: 'new', say: [7] }, null] }] };
    expect(withOldLines(twice, replied)).toEqual({ scenes: [{ snapshots: [{ name: 'p1', say: ['One.\nTwo.'] }, { name: 'p0', say: ['One. Two.'] }, { name: 'new', say: [7] }, null] }] });
  });
});
