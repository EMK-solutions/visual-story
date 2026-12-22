import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE } from '@visual-flow/story-core';
import { newStoryboard, THEME_CHOICE_MODEL, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { addNote, noteId, withApproval, withNote } from '@/lib/storyboard-notes';
import { runFromDoc, type StoryboardPrompt, type StoryboardRun } from '../storyboard-run';
import { checkUpdateAnswer, newUpdateVersionOf, NO_REASON, NOTHING_TO_KEEP, planUpdate, stoppedNotApplied, updateMessages, updatePromptRecord, updateRetryNote, updateText, type UpdatePlan } from '../storyboard-update';

type Json = Record<string, unknown>;

const NOW = new Date('2026-12-19T10:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map((segment) => segment.text);
const PARCEL = JSON.stringify(parcel.answer);
const UPDATE = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.answer);
const PROMPT: StoryboardPrompt = { system: 'The guide.', user: 'The script.', version: 'g-1' };
const N1 = { scope: 'frame', target: 'p3' } as const;
const N2 = { scope: 'key-visual', target: 'parcel' } as const;
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];

const versionOf = (over: Partial<StoryboardVersion> = {}): StoryboardVersion => ({
  id: 'v1',
  createdAt: NOW.toISOString(),
  mode: 'storyboard',
  input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: TEXTS } },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: null,
  seconds: 1,
  ...over,
});

/** The parcel doc: v1 = the parcel answer, the fixture's notes N1 (p3) and N2 (the parcel) on v1, p1 and p2 approved. */
function parcelDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  const [first, second] = KEY_FRAMES_UPDATE_FIXTURE.request.notes;
  const notes = withNote(withNote([], 'v1', N1, first?.text ?? '', NOW), 'v1', N2, second?.text ?? '', NOW);
  const approvals = withApproval(withApproval([], 'v1', 'p1', true, NOW), 'v1', 'p2', true, NOW);
  return { ...doc, settings: { ...doc.settings, themeId: 'daylight' }, scenes: SCENES, versions: [versionOf()], currentVersionId: 'v1', notes, approvals, ...over };
}

const runOf = (doc: StoryboardDoc): StoryboardRun => {
  const made = runFromDoc(doc, 'key-frames');
  if (!made.ok) throw new Error(made.error);
  return made.run;
};
const BASE = { version: versionOf(), answer: PARCEL };

function planOf(doc = parcelDoc()): UpdatePlan {
  const planned = planUpdate(doc, runOf(doc), 'v1', BASE);
  if (!planned.ok) throw new Error(planned.error);
  return planned.plan;
}

/** The parcel answer with one element changed. */
const withElement = (id: string, change: Json): string =>
  JSON.stringify({ ...parcel.answer, elements: (parcel.answer.elements as Json[]).map((element) => (element.id === id ? { ...element, ...change } : element)) });

describe('planUpdate', () => {
  it('plans the fixture: its notes, approvals and what is fixed', () => {
    const plan = planOf();
    expect(plan.fixed).toEqual({ frames: ['p1', 'p2'], approved: ['p1', 'p2'], keyVisuals: ['warehouse'] });
    expect(plan.request.notes.map((note) => note.handle)).toEqual(['N1', 'N2']);
    expect(plan.request).toEqual(KEY_FRAMES_UPDATE_FIXTURE.request);
    expect(plan.notes.map((note) => note.id)).toEqual([noteId('v1', N1), noteId('v1', N2)]);
    expect(plan.base.sheet.rows.map((row) => row.snapshotId)).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(plan.base.project.theme?.background).not.toBe('#f8fafc');
  });

  it('reads the base answer without its notApplied field', () => {
    const planned = planUpdate(parcelDoc(), runOf(parcelDoc()), 'v1', { version: versionOf({ mode: 'update', basedOn: 'v1' }), answer: UPDATE });
    expect(planned.ok).toBe(true);
    if (planned.ok) expect('notApplied' in (JSON.parse(planned.plan.base.answerText) as Json)).toBe(false);
  });

  it.each([
    ['no version', null, 404, 'No such version.'],
    ['an animated base', { version: versionOf({ mode: 'animated' }), answer: PARCEL }, 400, 'Only a storyboard can be updated; version v1 is an animated draft.'],
    [
      'words changed',
      { version: versionOf({ input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: [...TEXTS.slice(0, 3), 'Other words.'] } } }), answer: PARCEL },
      400,
      'The words changed since version v1. An update keeps the words of the version it starts from: create a new storyboard in step 3.',
    ],
    ['a base that is not JSON', { version: versionOf(), answer: 'not json' }, 400, 'Version v1 can no longer be read as a storyboard, so it cannot be updated.'],
    ['a base with no answer', { version: versionOf(), answer: null }, 400, 'Version v1 can no longer be read as a storyboard, so it cannot be updated.'],
  ])('refuses %s', (_, base, status, error) => {
    const doc = parcelDoc();
    expect(planUpdate(doc, runOf(doc), 'v1', base)).toEqual({ ok: false, status, error });
  });

  it('plans a note on a building block: what it frees and how the request names it', () => {
    const base = parcelDoc();
    const doc = { ...base, notes: withNote([], 'v1', { scope: 'block', target: 'element:parcel' }, 'Larger', NOW), approvals: [] };
    const plan = planUpdate(doc, runOf(doc), 'v1', BASE);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.plan.fixed).toEqual({ frames: ['p1'], approved: [], keyVisuals: ['warehouse'] });
    expect(updateText(plan.plan)).toContain('building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2)');
  });

  it('refuses a note on a building block that is not in the storyboard', () => {
    const doc = { ...parcelDoc(), notes: withNote([], 'v1', { scope: 'block', target: 'element:nope' }, 'Larger', NOW), approvals: [] };
    expect(planUpdate(doc, runOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'A note names building block "element:nope", which is not in this storyboard.' });
  });

  it('refuses a version without notes', () => {
    const doc = parcelDoc({ notes: [] });
    expect(planUpdate(doc, runOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Version v1 has no notes: write a note first.' });
  });

  it('plans 200 notes and refuses 201, before any run', () => {
    const noted = (count: number): StoryboardDoc =>
      parcelDoc({
        approvals: [],
        notes: Array.from({ length: count }, (_, index) => ({ id: `n-${index}`, scope: 'frame', target: 'p3', on: { frameId: 'p3' }, versionId: 'v1', text: 'Larger', at: NOW.toISOString() })),
      });
    expect(planOf(noted(200)).notes).toHaveLength(200);
    const doc = noted(201);
    expect(planUpdate(doc, runOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Version v1 has 201 notes; one update takes at most 200. Delete some first.' });
  });

  it('names the part a note is on in the request, and fixes the same as without it', () => {
    const doc = parcelDoc({ notes: addNote([], { id: 'n-part', versionId: 'v1', reach: N1, on: { frameId: 'p3', part: { kind: 'element', id: 'house' } }, text: 'A truck' }, NOW) });
    const plain = parcelDoc({ notes: withNote([], 'v1', N1, 'A truck', NOW) });
    const plan = planOf(doc);
    expect(updateText(plan)).toContain('- N1 · key frame "p3" (2.1 "To the door"), on element "house": A truck');
    expect(plan.fixed).toEqual(planOf(plain).fixed);
  });

  it('refuses a note on a part that is not in its key frame', () => {
    const doc = parcelDoc({ notes: addNote([], { id: 'n-part', versionId: 'v1', reach: N1, on: { frameId: 'p3', part: { kind: 'element', id: 'gone' } }, text: 'A truck' }, NOW) });
    expect(planUpdate(doc, runOf(doc), 'v1', BASE)).toEqual({
      ok: false,
      status: 400,
      error: 'A note was written on element "gone" in key frame "p3", which is not seen there. Select the part again or delete the note.',
    });
  });

  it('refuses an approved frame with a note', () => {
    const doc = parcelDoc();
    const noted = { ...doc, notes: withNote(doc.notes, 'v1', { scope: 'frame', target: 'p1' }, 'Smaller', NOW) };
    expect(planUpdate(noted, runOf(noted), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Key frame "p1" is approved and has a note: remove one of the two.' });
  });
});

describe('updateMessages and updatePromptRecord', () => {
  it('sends the base answer as the model turn, then the update request', () => {
    const plan = planOf();
    const messages = updateMessages(plan, PROMPT);
    expect(messages.map((message) => message.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[0]?.content).toBe(PROMPT.system);
    expect(messages[1]?.content).toBe(PROMPT.user);
    expect(JSON.parse(messages[2]?.content ?? '')).toEqual(parcel.answer);
    expect(messages[3]?.content).toBe(updateText(plan));
    expect(messages[3]?.content).toContain('- N1 · key frame "p3" (2.1 "To the door"): Show a truck instead of the house.');
  });

  it('writes the turns after the script request into the record', () => {
    const plan = planOf();
    const record = updatePromptRecord(plan, PROMPT);
    expect(record).toEqual({
      guideVersion: 'g-1',
      system: PROMPT.system,
      user: `${PROMPT.user}\n\n--- assistant: the answer of v1 ---\n${plan.base.answerText}\n\n--- user ---\n${updateText(plan)}`,
    });
  });
});

describe('checkUpdateAnswer', () => {
  it('builds the fixture answer in the doc theme, with N2 not applied', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), UPDATE);
    expect(faults).toEqual([]);
    expect(value?.toCheck).toEqual([]);
    expect(value?.project.theme?.background).toBe('#f8fafc');
    expect(value?.notApplied).toEqual([{ note: 'N2', partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }]);
    expect(value?.sheet?.rows.map((row) => row.snapshotId)).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('builds nothing from an answer that changes a fixed frame', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), withElement('parcel', { tone: 'positive' }));
    expect(value).toBeNull();
    expect(faults.some((fault) => fault.startsWith('Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different'))).toBe(true);
  });

  it('builds nothing from an answer that is the base again, with the "Nothing changed" fault', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), PARCEL);
    expect(value).toBeNull();
    expect(faults).toEqual(['Nothing changed. Carry out each note, or list it in "notApplied" with the reason.']);
  });

  it('stops at the base again with every note listed: nothing built, no fault, the reasons given', () => {
    const listed = [
      { note: 'N1', partly: false, reason: 'A truck does not fit.' },
      { note: 'N2', partly: false, reason: 'Approved.' },
    ];
    const plan = planOf();
    const answer = JSON.stringify({ ...parcel.answer, notApplied: listed });
    expect(checkUpdateAnswer(plan, answer)).toEqual({ value: null, faults: [] });
    expect(stoppedNotApplied(plan, answer)).toEqual([
      { noteId: noteId('v1', N1), partly: false, reason: 'A truck does not fit.' },
      { noteId: noteId('v1', N2), partly: false, reason: 'Approved.' },
    ]);
    expect(stoppedNotApplied(plan, UPDATE)).toBeNull();
  });

  it('counts an answer whose only change is the hint into a fixed frame as one that changed nothing', () => {
    const hinted = (notApplied: Json[]): string =>
      JSON.stringify({
        ...parcel.answer,
        snapshots: (parcel.answer.snapshots as Json[]).map((snapshot) => (snapshot.id === 'p2' ? { ...snapshot, hint: { moves: ['cut'], text: 'A cut to the shelf.', keeps: [] } } : snapshot)),
        notApplied,
      });
    const plan = planOf();
    const listed = hinted([
      { note: 'N1', partly: false, reason: 'R1' },
      { note: 'N2', partly: false, reason: 'R2' },
    ]);
    expect(checkUpdateAnswer(plan, listed)).toEqual({ value: null, faults: [] });
    expect(stoppedNotApplied(plan, listed)).toHaveLength(2);
    expect(checkUpdateAnswer(plan, hinted([]))).toEqual({ value: null, faults: ['Nothing changed. Carry out each note, or list it in "notApplied" with the reason.'] });
  });

  it('builds nothing from the base again with some note neither carried out nor listed, and says why', () => {
    const answer = JSON.stringify({ ...parcel.answer, notApplied: [{ note: 'N2', partly: false, reason: 'Approved.' }] });
    const { value, faults } = checkUpdateAnswer(planOf(), answer);
    expect(value).toBeNull();
    expect(faults).toEqual([
      'Note N1 on key frame "p3" (2.1) is not carried out: the frame came back the same. Carry it out, or list N1 in "notApplied" with the reason.',
      NOTHING_TO_KEEP,
    ]);
    expect(stoppedNotApplied(planOf(), answer)).toBeNull();
  });

  it('keeps a note the model ignored without listing it as not applied, with the reason code gives', () => {
    const doc = parcelDoc();
    const notes = withNote(doc.notes.filter((one) => one.target !== 'parcel'), 'v1', { scope: 'frame', target: 'p4' }, 'Show the figure larger.', NOW);
    const { value, faults } = checkUpdateAnswer(planOf({ ...doc, notes }), JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, notApplied: [] }));
    expect(faults).toEqual([
      'Note N2 on key frame "p4" (2.2) is not carried out: the frame came back the same. Carry it out, or list N2 in "notApplied" with the reason.',
    ]);
    expect(value?.notApplied).toEqual([{ note: 'N2', partly: false, reason: NO_REASON }]);
  });

  it('counts the palette of a tone seen in a fixed frame only when the theme is the model\'s', () => {
    const palette = { primary: '#2563eb', accent: '#f59e0b' };
    const base = { version: versionOf(), answer: JSON.stringify({ ...parcel.answer, palette }) };
    const answer = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, palette: { ...palette, accent: '#22c55e' } });
    const planWith = (doc: StoryboardDoc): UpdatePlan => {
      const planned = planUpdate(doc, runOf(doc), 'v1', base);
      if (!planned.ok) throw new Error(planned.error);
      return planned.plan;
    };
    const byModel = parcelDoc();
    const model = checkUpdateAnswer(planWith({ ...byModel, settings: { ...byModel.settings, themeId: THEME_CHOICE_MODEL } }), answer);
    expect(model.value).toBeNull();
    expect(model.faults.some((fault) => fault.startsWith('Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different'))).toBe(true);
    expect(checkUpdateAnswer(planWith(parcelDoc()), answer).value).not.toBeNull();
  });

  it('builds nothing from an answer that is not JSON', () => {
    expect(checkUpdateAnswer(planOf(), 'A truck.')).toEqual({ value: null, faults: ['The answer is not valid JSON.'] });
  });
});

describe('newUpdateVersionOf', () => {
  it('keeps an update version with the notes sent, what was fixed and the notes not applied', () => {
    const plan = planOf();
    const checked = checkUpdateAnswer(plan, UPDATE);
    if (checked.value === null) throw new Error('the fixture did not build');
    const version = newUpdateVersionOf({
      plan,
      prompt: PROMPT,
      built: { value: checked.value, round: 1, answer: UPDATE },
      attempts: [{ seconds: 1, answerChars: UPDATE.length, faults: [] }],
      provider: 'openai',
      model: 'gpt-6.2-sol',
      isAgent: false,
      costUsd: 0.01,
      seconds: 1,
      at: NOW.toISOString(),
    });
    expect(version).toMatchObject({ mode: 'update', basedOn: 'v1', answer: UPDATE, input: { format: 'key-frames', note: 'Update of v1: 2 notes; fixed: 2 key frames, 1 key visual.' } });
    expect(version.update).toEqual({
      notes: plan.notes,
      fixed: plan.fixed,
      notApplied: [{ noteId: noteId('v1', N2), partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }],
    });
    expect(version.update?.notes.map((note) => note.text)).toEqual(['Show a truck instead of the house.', 'Make the parcel green.']);
    expect(version.prompt).toEqual(updatePromptRecord(plan, PROMPT));
    expect(version.project).toBe(checked.value.project);
  });

  it('keeps an answer that carries out one of two notes on a frame, and names the other to check', () => {
    const onPart = (notes: StoryboardDoc['notes'], id: string, part: string): StoryboardDoc['notes'] =>
      addNote(notes, { id, versionId: 'v1', reach: N1, on: { frameId: 'p3', part: { kind: 'element', id: part } }, text: 'Another one' }, NOW);
    const plan = planOf(parcelDoc({ notes: onPart(onPart([], 'n-house', 'house'), 'n-parcel', 'parcel') }));
    const answer = JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.answer, notApplied: [] });
    const { value, faults } = checkUpdateAnswer(plan, answer);
    expect(faults).toEqual([]);
    if (value === null) throw new Error('the answer did not build');
    expect(value.toCheck).toEqual(['N2']);
    const version = newUpdateVersionOf({
      plan,
      prompt: PROMPT,
      built: { value, round: 1, answer },
      attempts: [{ seconds: 1, answerChars: answer.length, faults: [] }],
      provider: 'openai',
      model: 'gpt-6.2-sol',
      isAgent: false,
      costUsd: 0.01,
      seconds: 1,
      at: NOW.toISOString(),
    });
    expect(version.update).toEqual({ notes: plan.notes, fixed: plan.fixed, notApplied: [], toCheck: ['n-parcel'] });
  });
});

describe('updateRetryNote', () => {
  it('lists the faults and asks for all changes again, not for the whole storyboard', () => {
    expect(updateRetryNote(['Fault one.', 'Fault two.'])).toBe(
      [
        '## Faults of your last answer',
        '',
        'Fault one.',
        'Fault two.',
        '',
        'Nothing of your last answer was taken over. Fix the faults and send all your changes to the storyboard you are updating again, also those without a fault: the new and changed entries only, each complete, "remove" when something goes, and "notApplied". A fault can name an entry you did not send: then change what causes it, or send that entry too. Answer with the JSON object, nothing else.',
      ].join('\n'),
    );
  });
});
