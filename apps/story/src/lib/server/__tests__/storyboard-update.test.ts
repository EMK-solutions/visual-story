import { describe, expect, it } from 'vitest';
import { KEY_FRAMES_FIXTURES, KEY_FRAMES_UPDATE_FIXTURE, mergeUpdateAnswer, stagingOf, VERTICAL_FRAME, type Staging } from '@visual-flow/story-core';
import type { StoryLayout, StoryShape } from '@/lib/story-format';
import { newStoryboard, newVersionSchema, THEME_CHOICE_MODEL, type StoryboardDoc, type StoryboardScene, type NewVersion, type StoryboardVersion } from '@/lib/storyboard-doc';
import { addNote, noteId, withApproval, withNote } from '@/lib/storyboard-notes';
import { runSettings, storyboardPrompt, type RunSettings, type StoryboardPrompt } from '../storyboard-run';
import { checkUpdateAnswer, newUpdateVersionOf, NO_REASON, NOTHING_TO_KEEP, planUpdate, settingsOn, stoppedNotApplied, updateMessages, updatePromptRecord, updateRetryNote, updateText, type UpdatePlan, type UpdateResult } from '../storyboard-update';

type Json = Record<string, unknown>;

const NOW = new Date('2026-12-19T10:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map((segment) => segment.text);
const PARCEL = JSON.stringify(parcel.answer);
const UPDATE = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.answer);
/** The same update as its changes only, as the model answers (ADR-013). */
const CHANGES = JSON.stringify(KEY_FRAMES_UPDATE_FIXTURE.changes);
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

const settingsOf = (doc: StoryboardDoc): RunSettings => {
  const made = runSettings(doc);
  if (!made.ok) throw new Error(made.error);
  return made.settings;
};
const BASE = { version: versionOf(), answer: PARCEL };

function planOf(doc = parcelDoc(), base = BASE): UpdatePlan {
  const planned = planUpdate(doc, settingsOf(doc), base.version.id, base);
  if (!planned.ok) throw new Error(planned.error);
  return planned.plan;
}

/** The version kept of a built update. */
const versionFrom = (plan: UpdatePlan, value: UpdateResult, answer: string): NewVersion =>
  newUpdateVersionOf({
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
    const planned = planUpdate(parcelDoc(), settingsOf(parcelDoc()), 'v1', { version: versionOf({ mode: 'update', basedOn: 'v1' }), answer: UPDATE });
    expect(planned.ok).toBe(true);
    if (planned.ok) expect('notApplied' in (JSON.parse(planned.plan.base.answerText) as Json)).toBe(false);
  });

  it.each([
    ['no version', null, 404, 'No such version.'],
    ['an animated base', { version: versionOf({ mode: 'animated' }), answer: PARCEL }, 400, 'Only a storyboard can be updated; version v1 is an animated draft.'],
    [
      'a base larger than a storyboard may be',
      { version: versionOf({ input: { schema: 1, made: 'model', format: 'key-frames', script: { segments: [...TEXTS, ...Array.from({ length: 197 }, (_unused, index) => `More ${index}.`)] } } }), answer: PARCEL },
      400,
      'The story would have 201 speech segments; a storyboard holds at most 200.',
    ],
    ['a base that is not JSON', { version: versionOf(), answer: 'not json' }, 400, 'Version v1 can no longer be read as a storyboard, so it cannot be updated.'],
    ['a base with no answer', { version: versionOf(), answer: null }, 400, 'Version v1 can no longer be read as a storyboard, so it cannot be updated.'],
  ])('refuses %s', (_, base, status, error) => {
    const doc = parcelDoc();
    expect(planUpdate(doc, settingsOf(doc), 'v1', base)).toEqual({ ok: false, status, error });
  });

  it('plans a note on a building block: what it frees and how the request names it', () => {
    const base = parcelDoc();
    const doc = { ...base, notes: withNote([], 'v1', { scope: 'block', target: 'element:parcel' }, 'Larger', NOW), approvals: [] };
    const plan = planUpdate(doc, settingsOf(doc), 'v1', BASE);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.plan.fixed).toEqual({ frames: ['p1'], approved: [], keyVisuals: ['warehouse'] });
    expect(updateText(plan.plan)).toContain('building block "element:parcel" (element "parcel", in key frames 1.2, 2.1, 2.2)');
  });

  it('refuses a note on a building block that is not in the storyboard', () => {
    const doc = { ...parcelDoc(), notes: withNote([], 'v1', { scope: 'block', target: 'element:nope' }, 'Larger', NOW), approvals: [] };
    expect(planUpdate(doc, settingsOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'A note names building block "element:nope", which is not in this storyboard.' });
  });

  it('refuses a version without notes', () => {
    const doc = parcelDoc({ notes: [] });
    expect(planUpdate(doc, settingsOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Version v1 has no notes: write a note first.' });
  });

  it('plans 200 notes and refuses 201, before any run', () => {
    const noted = (count: number): StoryboardDoc =>
      parcelDoc({
        approvals: [],
        notes: Array.from({ length: count }, (_, index) => ({ id: `n-${index}`, scope: 'frame', target: 'p3', on: { frameId: 'p3' }, versionId: 'v1', text: 'Larger', at: NOW.toISOString() })),
      });
    expect(planOf(noted(200)).notes).toHaveLength(200);
    const doc = noted(201);
    expect(planUpdate(doc, settingsOf(doc), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Version v1 has 201 notes; one update takes at most 200. Delete some first.' });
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
    expect(planUpdate(doc, settingsOf(doc), 'v1', BASE)).toEqual({
      ok: false,
      status: 400,
      error: 'A note was written on element "gone" in key frame "p3", which is not seen there. Select the part again or delete the note.',
    });
  });

  it('refuses an approved frame with a note', () => {
    const doc = parcelDoc();
    const noted = { ...doc, notes: withNote(doc.notes, 'v1', { scope: 'frame', target: 'p1' }, 'Smaller', NOW) };
    expect(planUpdate(noted, settingsOf(noted), 'v1', BASE)).toEqual({ ok: false, status: 400, error: 'Key frame "p1" is approved and has a note: remove one of the two.' });
  });
});

describe('the colours of an update', () => {
  const drawnIn = (preset: string): StoryboardVersion => versionOf({ input: { ...versionOf().input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset }], notes: [] } } });
  const withTheme = (themeId: StoryboardDoc['settings']['themeId']): StoryboardDoc => {
    const doc = parcelDoc();
    return { ...doc, settings: { ...doc.settings, themeId } };
  };

  it('are those of the preset the base is drawn in, when the model chooses', () => {
    expect(planOf(withTheme(THEME_CHOICE_MODEL), { ...BASE, version: drawnIn('ocean') }).run).toMatchObject({ theme: 'ocean', guide: { theme: 'ocean' } });
  });

  it("are the model's own on a base in the model's colours", () => {
    const { run } = planOf(withTheme(THEME_CHOICE_MODEL));
    expect(run.theme).toBeNull();
    expect('theme' in run.guide).toBe(false);
  });

  it('are the chosen preset, whatever the base is drawn in', () => {
    expect(planOf(withTheme('forest'), { ...BASE, version: drawnIn('ocean') }).run).toMatchObject({ theme: 'forest', guide: { theme: 'forest' } });
  });

  it('never change the inputs', () => {
    const settings = settingsOf(withTheme('forest'));
    const before = structuredClone(settings);
    const look = { theme: 'ocean', font: 'inter' } as const;
    expect(settingsOn(settings, { themeId: THEME_CHOICE_MODEL }, look)).toEqual({ ...before, theme: 'ocean', guide: { ...before.guide, theme: 'ocean' } });
    expect(settings).toEqual(before);
    expect(look).toEqual({ theme: 'ocean', font: 'inter' });
  });
});

describe('the words of an update', () => {
  const [FIRST, SECOND] = SCENES as [StoryboardScene, StoryboardScene];
  const more = Array.from({ length: 11 }, (_, index): StoryboardScene => ({ id: `scene-more${index}`, title: '', shows: '', speech: `Scene ${index} more.` }));
  const built = (plan: UpdatePlan): NewVersion => {
    const { value } = checkUpdateAnswer(plan, CHANGES);
    if (value === null) throw new Error('the changes did not build');
    return versionFrom(plan, value, CHANGES);
  };
  const idsOf = (version: NewVersion) => version.scenes?.map(({ sceneId }) => sceneId);

  it.each<[string, StoryboardScene[], (string | null)[]]>([
    ['the words of one scene changed', [FIRST, { ...SECOND, speech: 'Quite other words.' }], [FIRST.id, SECOND.id]],
    ['a scene was deleted', [SECOND], [null, SECOND.id]],
    ['a scene has no words any more', [{ ...FIRST, speech: '' }, SECOND], [FIRST.id, SECOND.id]],
    ['a line of the script starts with #', [FIRST, { ...SECOND, speech: `${SECOND.speech}\n# Not spoken` }], [FIRST.id, SECOND.id]],
    ['there are 13 scenes', [FIRST, SECOND, ...more], [FIRST.id, SECOND.id]],
  ])('are those of the version when %s', async (_, scenes, ids) => {
    const plan = planOf(parcelDoc({ scenes }), { version: withNotes, answer: PARCEL });
    expect(plan.run.segments).toEqual(TEXTS);
    expect(plan.run.scenes).toEqual([
      { title: 'In the warehouse', description: '', first: 1, last: 2 },
      { title: 'On the road', description: 'The parcel travels.', first: 3, last: 4 },
    ]);
    const { user } = await storyboardPrompt(plan.run);
    for (const text of TEXTS) expect(user).toContain(text);
    expect(user).not.toMatch(/Quite other words|Not spoken|more\./);
    const version = built(plan);
    expect(version.input.script.segments).toEqual(TEXTS);
    expect(version.scenes?.map(({ answerSceneId, first, last }) => [answerSceneId, first, last])).toEqual([
      ['warehouse', 1, 2],
      ['delivery', 3, 4],
    ]);
    expect(idsOf(version)).toEqual(ids);
    expect(newVersionSchema.safeParse(version).success).toBe(true);
  });

  /** An old base: no scenes stored, ids found by the words or the title. */
  const withNotes = versionOf({
    input: { ...versionOf().input, guide: { core: 'c', version: 'g', params: [], notes: [{ scope: 'scene', target: 'On the road', segments: [3, 4], text: 'The parcel travels.' }] } },
  });

  it('keeps the stored scenes of the base, whatever the document has', () => {
    const scenes = [
      { sceneId: 'scene-gone', title: 'Before', shows: 'A hall.', first: 1, last: 2, answerSceneId: 'warehouse' },
      { sceneId: null, title: 'On the road', shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
    ];
    const plan = planOf(parcelDoc(), { version: versionOf({ scenes }), answer: PARCEL });
    expect(plan.run.scenes[0]).toEqual({ title: 'Before', description: 'A hall.', first: 1, last: 2 });
    expect(built(plan).scenes).toEqual(scenes);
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
      const planned = planUpdate(doc, settingsOf(doc), 'v1', base);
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
    const version = versionFrom(plan, checked.value, UPDATE);
    expect(version).toMatchObject({ mode: 'update', basedOn: 'v1', answer: checked.value.answerText, input: { format: 'key-frames', note: 'Update of v1: 2 notes; fixed: 2 key frames, 1 key visual.' } });
    expect(version.update).toEqual({
      notes: plan.notes,
      fixed: plan.fixed,
      notApplied: [{ noteId: noteId('v1', N2), partly: false, reason: 'The parcel is in the approved key frame 1.2, so its colour stays as it is.' }],
    });
    expect(version.update?.notes.map((note) => note.text)).toEqual(['Show a truck instead of the house.', 'Make the parcel green.']);
    expect(version.prompt).toEqual(updatePromptRecord(plan, PROMPT));
    expect(version.project).toBe(checked.value.project);
    expect(version.scenes?.map(({ sceneId, answerSceneId, first, last }) => [sceneId, answerSceneId, first, last])).toEqual([
      ['scene-aaaa1111', 'warehouse', 1, 2],
      ['scene-bbbb2222', 'delivery', 3, 4],
    ]);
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
    const version = versionFrom(plan, value, answer);
    expect(version.update).toEqual({ notes: plan.notes, fixed: plan.fixed, notApplied: [], toCheck: ['n-parcel'] });
  });
});

describe('an answer that holds the changes only (ADR-013)', () => {
  const NOTHING_CHANGED = 'Nothing changed. Carry out each note, or list it in "notApplied" with the reason.';
  const LISTED = [
    { note: 'N1', partly: false, reason: 'A truck does not fit.' },
    { note: 'N2', partly: false, reason: 'Approved.' },
  ];
  const elementOf = (id: string): Json | undefined => (parcel.answer.elements as Json[]).find((element) => element.id === id);
  const snapshotOf = (answer: Json, id: string): Json | undefined => (answer.snapshots as Json[]).find((snapshot) => snapshot.id === id);

  it('builds the whole storyboard from the changes', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), CHANGES);
    expect(faults).toEqual([]);
    expect(value?.notApplied.map((entry) => entry.note)).toEqual(['N2']);
    expect(value?.sheet?.rows.map((row) => row.snapshotId)).toEqual(['p1', 'p2', 'p3', 'p4']);
    const { notApplied, ...changes } = KEY_FRAMES_UPDATE_FIXTURE.changes;
    expect(notApplied).toBeDefined();
    const kept = JSON.parse(value?.answerText ?? '') as Json;
    expect(kept).toEqual(mergeUpdateAnswer(parcel.answer, changes).answer);
    expect(Object.keys(kept)).not.toContain('notApplied');
    expect(Object.keys(kept)).not.toContain('remove');
  });

  it('names a fixed frame that a shared element changes, though the frame was not sent', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), JSON.stringify({ elements: [{ ...elementOf('parcel'), tone: 'positive' }], notApplied: [] }));
    expect(value).toBeNull();
    expect(faults.some((fault) => fault.startsWith('Key frame "p2" (1.2) is fixed (approved) but changed: "parcel" looks different'))).toBe(true);
  });

  it('says that a number of a fixed frame is written as before when only another frame was sent', () => {
    const churn: Json = { id: 'churn', tone: 'warning', content: { kind: 'figure', value: 7, suffix: '%', label: 'Churn' } };
    const contentsOf: Record<string, Json> = {
      p1: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['warehouse', 'churn'] } },
      p3: { main: { arrange: 'row', ids: ['parcel', 'churn'] } },
    };
    const base: Json = {
      ...parcel.answer,
      elements: [...(parcel.answer.elements as Json[]), churn],
      snapshots: (parcel.answer.snapshots as Json[]).map((snapshot) => ({ ...snapshot, contents: contentsOf[String(snapshot.id)] ?? snapshot.contents })),
    };
    // 7.5 in p3 gives the number one decimal everywhere, so the fixed p1 shows 7.0%.
    const answer = JSON.stringify({ snapshots: [{ ...snapshotOf(base, 'p3'), states: { churn: { value: 7.5 } } }], notApplied: [LISTED[1]] });
    const { value, faults } = checkUpdateAnswer(planOf(parcelDoc(), { version: versionOf(), answer: JSON.stringify(base) }), answer);
    expect(value).toBeNull();
    const fault = faults.find((one) => one.startsWith('Key frame "p1" (1.1) is fixed (approved) but changed'));
    expect(fault).toContain('"churn" looks different though it is written as before');
  });

  it('stops when nothing is sent and every note is listed', () => {
    const answer = JSON.stringify({ notApplied: LISTED });
    expect(checkUpdateAnswer(planOf(), answer)).toEqual({ value: null, faults: [] });
    expect(stoppedNotApplied(planOf(), answer)).toEqual([
      { noteId: noteId('v1', N1), partly: false, reason: 'A truck does not fit.' },
      { noteId: noteId('v1', N2), partly: false, reason: 'Approved.' },
    ]);
  });

  it.each([
    ['nothing at all', {}, [NOTHING_CHANGED]],
    ['no entry and no note listed', { notApplied: [] }, [NOTHING_CHANGED]],
    [
      'no entry and some notes listed',
      { notApplied: [LISTED[1]] },
      ['Note N1 on key frame "p3" (2.1) is not carried out: the frame came back the same. Carry it out, or list N1 in "notApplied" with the reason.', NOTHING_TO_KEEP],
    ],
    [
      'every note listed beside a fault of the merge',
      { remove: { elements: ['gone'] }, notApplied: LISTED },
      ['"remove" names the element "gone", which is not in the storyboard you are updating.', NOTHING_TO_KEEP],
    ],
  ])('sends back an answer with %s', (_, answer, faults) => {
    const text = JSON.stringify(answer);
    expect(checkUpdateAnswer(planOf(), text)).toEqual({ value: null, faults });
    expect(stoppedNotApplied(planOf(), text)).toBeNull();
  });

  it('builds a good change beside a fault of the merge, and lists the fault', () => {
    const { value, faults } = checkUpdateAnswer(planOf(), JSON.stringify({ ...KEY_FRAMES_UPDATE_FIXTURE.changes, remove: { elements: ['house', 'gone'] } }));
    expect(faults).toEqual(['"remove" names the element "gone", which is not in the storyboard you are updating.']);
    expect(value?.sheet?.rows).toHaveLength(4);
  });

  it.each([['a list', '[]'], ['a string', '"A truck."']])('builds nothing from %s', (_, answer) => {
    expect(checkUpdateAnswer(planOf(), answer)).toEqual({ value: null, faults: ['The answer is not one JSON object.'] });
  });

  it('keeps the whole storyboard, which a second update starts from', () => {
    const plan = planOf();
    const first = checkUpdateAnswer(plan, CHANGES).value;
    if (first === null) throw new Error('the changes did not build');
    const kept = versionFrom(plan, first, CHANGES);
    expect(kept.answer).toBe(first.answerText);
    expect(kept.answer).not.toBe(CHANGES);

    const v2 = versionOf({ id: 'v2', mode: 'update', basedOn: 'v1' });
    const doc = parcelDoc({ versions: [versionOf(), v2], currentVersionId: 'v2', approvals: [], notes: withNote([], 'v2', { scope: 'frame', target: 'p4' }, 'Show the figure alone.', NOW) });
    const p4 = { ...snapshotOf(parcel.answer, 'p4'), contents: { main: { ids: ['on-time'] } }, hint: { moves: ['replace', 'count'], text: 'The share takes the place of the parcel and counts up to 98%.', keeps: [] } };
    const second = checkUpdateAnswer(planOf(doc, { version: v2, answer: kept.answer }), JSON.stringify({ snapshots: [p4], notApplied: [] }));
    expect(second.faults).toEqual([]);
    const answer = JSON.parse(second.value?.answerText ?? '') as Json;
    expect(snapshotOf(answer, 'p3')?.contents).toEqual({ main: { arrange: 'row', ids: ['parcel', 'truck'] } });
    expect((answer.elements as Json[]).map((element) => element.id)).toContain('truck');
    expect(snapshotOf(answer, 'p4')).toEqual(p4);
  });
});

describe('the layouts of an update', () => {
  const CONTENT: Staging = { kind: 'content' };
  const LEFT: Staging = { kind: 'beside', side: 'left' };
  const BELOW: Staging = { kind: 'stacked', speaker: 'bottom' };
  const baseIn = (shape: StoryShape, warehouse: Staging, delivery: Staging, answer = PARCEL): typeof BASE => {
    const layout: StoryLayout = { shape, scenes: [{ first: 1, last: 2, staging: warehouse }, { first: 3, last: 4, staging: delivery }] };
    return { version: versionOf({ input: { ...versionOf().input, layout } }), answer };
  };
  const built = (plan: UpdatePlan, answer = CHANGES): UpdateResult => {
    const { value, faults } = checkUpdateAnswer(plan, answer);
    expect(faults).toEqual([]);
    if (value === null) throw new Error('Nothing was built.');
    return value;
  };
  const kindsOf = ({ project }: UpdateResult): Record<string, string> => Object.fromEntries(project.story.snapshots.map((snapshot) => [snapshot.id, stagingOf(snapshot).kind]));

  it('are those of its base, also when Brief has another shape by now', () => {
    const base = baseIn('9:16', BELOW, { kind: 'stacked', speaker: 'top' });
    const plan = planOf(parcelDoc({ versions: [base.version] }), base);
    expect(plan.run.layout).toEqual(base.version.input.layout);
    const value = built(plan);
    expect(value.project.frame).toEqual(VERTICAL_FRAME);
    expect(kindsOf(value)).toEqual({ p1: 'stacked', p2: 'stacked', p3: 'stacked', p4: 'stacked' });
    expect(value.project.story.snapshots.at(-1)?.staging).toEqual({ kind: 'stacked', speaker: 'top' });
    expect(versionFrom(plan, value, CHANGES).input.layout).toEqual(base.version.input.layout);
  });

  it('are not taken from the format for a plain base', () => {
    const doc = parcelDoc();
    const format = { shape: '9:16', staging: BELOW } as const;
    expect('layout' in planOf({ ...doc, settings: { ...doc.settings, format } }).run).toBe(false);
  });

  it('are given to a key frame the model adds, by its scene', () => {
    const base = baseIn('16:9', CONTENT, LEFT);
    const added = { id: 'p3b', title: 'At the door', areas: { template: 'header-main' }, contents: { main: { arrange: 'row', ids: ['parcel', 'house'] } }, hint: { moves: ['move'], text: 'The parcel comes closer.', keeps: ['parcel'] } };
    const changes = {
      snapshots: [added, { ...(parcel.answer.snapshots as Json[])[3], hint: { moves: ['move', 'count'], text: 'The share counts up.', keeps: ['parcel'] } }],
      scenes: [{ id: 'delivery', title: 'On the road', beats: [{ id: 'b3', snapshotId: 'p3b', speechSegmentId: 's3' }, { id: 'b4', snapshotId: 'p4', speechSegmentId: 's4' }] }],
      remove: { snapshots: ['p3'] },
      notApplied: [{ note: 'N2', reason: 'The parcel is in an approved key frame.' }],
    };
    expect(kindsOf(built(planOf(parcelDoc({ versions: [base.version] }), base), JSON.stringify(changes)))).toMatchObject({ p1: 'content', p3b: 'beside', p4: 'beside' });
  });

  it('never stand in the answer that goes back to the model', () => {
    const staged = JSON.stringify({ ...parcel.answer, snapshots: (parcel.answer.snapshots as Json[]).map((frame) => ({ ...frame, staging: LEFT })) });
    const base = baseIn('16:9', LEFT, LEFT, staged);
    const plan = planOf(parcelDoc({ versions: [base.version] }), base);
    expect(updateMessages(plan, PROMPT)[2]?.content).not.toContain('staging');
    expect(JSON.parse(plan.base.answerText)).toEqual(parcel.answer);
    expect(kindsOf(built(plan))).toMatchObject({ p1: 'beside', p4: 'beside' });
  });

  it('are named as not the model\'s to change, only with a layout', () => {
    const line = /\n\nThe author sets the layouts in the script, not you: .* say that the layout is set under Script\.$/;
    const base = baseIn('16:9', LEFT, CONTENT);
    expect(updateText(planOf(parcelDoc({ versions: [base.version] }), base))).toMatch(line);
    expect(updateText(planOf())).not.toContain('The author sets the layouts');
  });
});

describe('earlier notes (SU P2)', () => {
  const HEAD = 'Earlier notes of the author, oldest first.';
  const N1_LINE = '- key frame "p3" (2.1 "To the door"): Show a truck instead of the house.';

  /** v2 as the fixture update of v1 keeps it: N1 applied, N2 not. `notes` are written on v2. */
  function secondPlan(target: Parameters<typeof withNote>[2], text: string): UpdatePlan {
    const plan = planOf();
    const value = checkUpdateAnswer(plan, CHANGES).value;
    if (value === null) throw new Error('the changes did not build');
    const { update, answer } = versionFrom(plan, value, CHANGES);
    const v2 = versionOf({ id: 'v2', mode: 'update', basedOn: 'v1', update });
    const doc = parcelDoc({ versions: [versionOf(), v2], currentVersionId: 'v2', approvals: [], notes: withNote([], 'v2', target, text, NOW) });
    return planOf(doc, { version: v2, answer: answer ?? '' });
  }

  it('sends the applied note along, not the one that was not applied, and records the new note only', () => {
    const plan = secondPlan({ scope: 'story' }, 'Calmer.');
    const [before, after] = updateText(plan).split(HEAD);
    expect(before).toContain('- N1 · the whole story: Calmer.');
    expect(after).toContain(N1_LINE);
    expect(updateText(plan)).not.toContain('Make the parcel green.');
    expect(plan.notes.map((note) => note.text)).toEqual(['Calmer.']);
    expect(plan.request.notes.map((note) => note.text)).toEqual(['Calmer.']);

    const p4 = { ...(parcel.answer.snapshots as Json[]).find((snapshot) => snapshot.id === 'p4'), contents: { main: { ids: ['on-time'] } } };
    const hint = { moves: ['replace', 'count'], text: 'The share takes the place of the parcel and counts up to 98%.', keeps: [] };
    const answer = JSON.stringify({ snapshots: [{ ...p4, hint }], notApplied: [] });
    const value = checkUpdateAnswer(plan, answer).value;
    if (value === null) throw new Error('the second update did not build');
    const version = versionFrom(plan, value, answer);
    expect(version.update?.notes.map((note) => note.text)).toEqual(['Calmer.']);
    expect(version.prompt?.user).toContain(HEAD);
    expect(version.prompt?.user).toContain(N1_LINE);
  });

  it('has no section when the only frame an earlier note reaches is fixed', () => {
    const plan = secondPlan({ scope: 'frame', target: 'p4' }, 'Show the figure alone.');
    expect(plan.fixed.frames).toContain('p3');
    expect(updateText(plan)).not.toContain(HEAD);
    expect('earlier' in plan.request).toBe(false);
  });

  it('has none for an update of the first version', () => {
    expect('earlier' in planOf().request).toBe(false);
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
