// @vitest-environment node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { DRAFT_UPDATE, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { withApproval, withNote, type NotePlace } from '@/lib/storyboard-notes';
import { versionKind } from '@/lib/version-kind';
import { runSettings, storyboardPrompt } from '../storyboard-run';
import { checkUpdateAnswer, newUpdateVersionOf, planUpdate, stoppedNotApplied, updateMessages, updateRetryNote, updateText, type StoredBase, type UpdatePlan } from '../storyboard-update';
import { checkV3Value } from '../v3-story';

/** *Update* on an animated draft (DN3, ADR-022), with invented answers. */

type Json = Record<string, unknown>;
const NOW = new Date('2026-12-25T10:00:00.000Z');
const { answer, segments, goodChanges, movesFixedFrame } = DRAFT_UPDATE;
const TEXTS = segments.map(({ text }) => text);
const ANSWER = JSON.stringify(answer);
const PROJECT = checkV3Value(answer, segments, 'v3-story', { requirePanelTypes: false }).project as Project;
const SCENES: StoryboardScene[] = [
  { id: 'scene-aaaa1111', title: 'In the warehouse', shows: '', speech: `${TEXTS[0]} ${TEXTS[1]}` },
  { id: 'scene-bbbb2222', title: 'On the road', shows: '', speech: `${TEXTS[2]} ${TEXTS[3]}` },
];
const FRAME: NotePlace = { scope: 'frame', target: 'p3' };

const VERSION: StoryboardVersion = {
  id: 'v1',
  createdAt: NOW.toISOString(),
  mode: 'animated',
  input: { schema: 1, made: 'model', format: 'v3', script: { segments: TEXTS } },
  answerFile: 'v1.answer.json',
  projectFile: 'v1.project.json',
  promptFile: null,
  costUsd: null,
  seconds: 1,
};
const BASE: StoredBase = { version: VERSION, answer: ANSWER, project: PROJECT };

/** The draft with a note on the motion into p3; p1 approved. */
function draftDoc(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  return {
    ...doc,
    scenes: SCENES,
    versions: [VERSION],
    currentVersionId: 'v1',
    notes: withNote([], 'v1', FRAME, 'Let it come in more slowly', NOW),
    approvals: withApproval([], 'v1', 'p1', true, NOW),
    ...over,
  };
}

const planned = (doc = draftDoc(), base = BASE) => {
  const made = runSettings(doc);
  if (!made.ok) throw new Error(made.error);
  return planUpdate(doc, made.settings, 'v1', base);
};
function planOf(doc?: StoryboardDoc, base?: StoredBase): UpdatePlan {
  const made = planned(doc, base);
  if (!made.ok) throw new Error(made.error);
  return made.plan;
}
const check = (changes: unknown, plan = planOf()) => checkUpdateAnswer(plan, JSON.stringify(changes));

describe('planUpdate of an animated draft', () => {
  it('plans a run of the animated kind, with the frames no note reaches fixed', () => {
    const plan = planOf();
    expect(plan.run.mode).toBe('animated');
    expect(plan.fixed).toMatchObject({ frames: ['p1', 'p2', 'p4'], approved: ['p1'] });
  });

  it('refuses a draft without notes, and one whose every frame is approved', () => {
    expect(planned(draftDoc({ notes: [] }))).toMatchObject({ ok: false, status: 400, error: 'Version v1 has no notes: write a note first.' });
    const approvals = ['p1', 'p2', 'p3', 'p4'].reduce((list, id) => withApproval(list, 'v1', id, true, NOW), draftDoc().approvals);
    const story = withNote([], 'v1', { scope: 'story' }, 'Calmer', NOW);
    expect(planned(draftDoc({ approvals, notes: story }))).toMatchObject({ ok: false, status: 400, error: expect.stringMatching(/^No frame may change/) as string });
  });

  it('refuses an answer that cannot be read, and a draft without its project', () => {
    const error = 'Version v1 can no longer be read as an animated draft, so it cannot be updated.';
    expect(planned(undefined, { ...BASE, answer: '{' })).toEqual({ ok: false, status: 400, error });
    expect(planned(undefined, { ...BASE, project: null })).toEqual({ ok: false, status: 400, error });
  });
});

describe('the request of a draft', () => {
  it('sends the guide of animated drafts, the base answer with its moves, and how to change a move', async () => {
    const plan = planOf();
    const prompt = await storyboardPrompt(plan.run);
    const messages = updateMessages(plan, prompt);
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[0]?.content).not.toMatch(/^# Drawing a storyboard/);
    expect((JSON.parse(messages[2]?.content ?? '') as Json).transitions).toEqual(answer.transitions);
    expect(updateText(plan)).toMatch(/^Update the story of your answer above\./);
    expect(updateText(plan)).toContain('"transitions"');
    expect(updateRetryNote(['x'], true)).not.toMatch(/storyboard/);
  });
});

describe('checkUpdateAnswer of a draft', () => {
  it('builds when only the move of the noted frame changed, and keeps every other move', () => {
    const { value, faults } = check(goodChanges);
    expect(faults).toEqual([]);
    const { transitions } = JSON.parse(value?.answerText ?? '{}') as { transitions: Json[] };
    const before = answer.transitions as Json[];
    expect(transitions.find((one) => one.toSnapshotId === 'p3')?.durationSeconds).toBe(2.4);
    expect(transitions.filter((one) => one.toSnapshotId !== 'p3')).toEqual(before.filter((one) => one.toSnapshotId !== 'p3'));
    expect(value?.toCheck).toEqual([]);
  });

  it('builds nothing when the move into a fixed frame changed', () => {
    const { value, faults } = check(movesFixedFrame);
    expect(value).toBeNull();
    expect(faults.some((fault) => fault.includes('"p2"') && fault.includes('move'))).toBe(true);
  });

  it('does not take the same moves sent again for a note carried out', () => {
    const { value, faults } = check({ transitions: answer.transitions, notApplied: [] });
    expect(value).toBeNull();
    expect(faults).toEqual(['Nothing changed. Carry out each note, or list it in "notApplied" with the reason.']);
  });

  it('sends back no fault that the draft had before, but every new one', () => {
    const icon = { id: 'odd', content: { kind: 'icon', icon: 'lucide:no-such-icon' } };
    const old = JSON.stringify({ ...answer, elements: [...(answer.elements as Json[]), icon] });
    const plan = planOf(undefined, { ...BASE, answer: old });
    expect(check(goodChanges, plan).faults).toEqual([]);
    const { faults } = check({ ...goodChanges, elements: [{ ...icon, id: 'odder' }] }, plan);
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('"odder"');
  });

  it('does not ask to undo a slower move that a note asked for', () => {
    const slow = (answer.transitions as Json[]).filter((one) => one.toSnapshotId === 'p3').map((one) => ({ ...one, durationSeconds: 4 }));
    const { value, faults } = check({ transitions: slow, notApplied: [] });
    expect(value).not.toBeNull();
    expect(faults).toEqual([]);
    const story = planOf(draftDoc({ approvals: [], notes: withNote([], 'v1', { scope: 'story' }, 'Calmer', NOW) }));
    expect(check({ transitions: slow, notApplied: [] }, story).faults).toEqual([expect.stringMatching(/^Silence of/)]);
  });

  it('stops when nothing changed and the note is listed with its reason', () => {
    const plan = planOf();
    const listed = JSON.stringify({ notApplied: [{ note: 'N1', partly: false, reason: 'It is slow already.' }] });
    expect(checkUpdateAnswer(plan, listed)).toEqual({ value: null, faults: [] });
    expect(stoppedNotApplied(plan, listed)).toMatchObject([{ reason: 'It is slow already.' }]);
  });
});

describe('an update of a stored draft whose header stands still while the camera moves', () => {
  const read = (name: string): string => readFileSync(path.join(__dirname, '../../../../frame-areas', name), 'utf8');
  const project = JSON.parse(read('fa-keep-goal.project.json')) as Project;
  const texts = project.speech.segments.map(({ text }) => text);
  const goal = JSON.parse(read('fa-keep-goal.answer.json')) as { snapshots: Json[]; elements: Json[] };
  const version: StoryboardVersion = { ...VERSION, input: { ...VERSION.input, script: { segments: texts } } };
  const plan = planOf(draftDoc({ scenes: [], versions: [version], approvals: [], notes: withNote([], 'v1', { scope: 'frame', target: 'p1' }, 'Closer', NOW) }), { version, answer: JSON.stringify(goal), project });
  const camera = project.story.snapshots[0]?.camera ?? { x: 0, y: 0, width: project.frame.designWidth, height: project.frame.designHeight };
  const closer = { ...goal.snapshots[0], camera: { ...camera, width: camera.width * 0.8, height: camera.height * 0.8 } };
  const anchorOf = (made: Project | undefined): unknown => made?.story.elements.find(({ id }) => id === 'goal')?.anchor;

  it('keeps it standing in the other moves when the camera of the noted frame changes', () => {
    expect(anchorOf(plan.base.project)).toBe('view');
    const { value } = check({ snapshots: [closer], notApplied: [] }, plan);
    expect(anchorOf(value?.project)).toBe('view');
  });

  it('refuses an answer that takes the anchor away itself', () => {
    const element = goal.elements.find(({ id }) => id === 'goal');
    const { value, faults } = check({ snapshots: [closer], elements: [{ ...element, anchor: 'world' }], notApplied: [] }, plan);
    expect(value).toBeNull();
    expect(faults.length).toBeGreaterThan(0);
  });
});

describe('the kept version of an updated draft', () => {
  const keptOf = (plan: UpdatePlan, changes: unknown) => {
    const text = JSON.stringify(changes);
    const { value } = checkUpdateAnswer(plan, text);
    if (value === null) throw new Error('The update builds');
    const version = newUpdateVersionOf({
      plan,
      prompt: { system: 'The guide.', user: 'The script.', version: 'g-1' },
      built: { value, round: 1, answer: text },
      attempts: [{ seconds: 1, answerChars: text.length, faults: [] }],
      provider: 'openai',
      model: 'gpt-6.2-sol',
      isAgent: false,
      costUsd: 0.01,
      seconds: 1,
      at: NOW.toISOString(),
    });
    return newVersionSchema.parse(version);
  };

  it('is an update that stays animated, with its record', () => {
    const kept = keptOf(planOf(), goodChanges);
    expect(kept).toMatchObject({ mode: 'update', basedOn: 'v1', input: { format: 'v3' }, update: { fixed: { frames: ['p1', 'p2', 'p4'] } } });
    expect(versionKind(kept)).toBe('animated');
  });

  it('can be updated again, from the merged answer', () => {
    const kept = keptOf(planOf(), goodChanges);
    const v2: StoryboardVersion = { ...VERSION, id: 'v2', mode: 'update', basedOn: 'v1', update: kept.update };
    const doc = draftDoc({ versions: [VERSION, v2], currentVersionId: 'v2', notes: withNote([], 'v2', { scope: 'frame', target: 'p4' }, 'Faster', NOW), approvals: [] });
    const made = runSettings(doc);
    if (!made.ok) throw new Error(made.error);
    const again = planUpdate(doc, made.settings, 'v2', { version: v2, answer: kept.answer, project: kept.project as Project });
    if (!again.ok) throw new Error(again.error);
    expect(again.plan.run.mode).toBe('animated');
    const { transitions } = JSON.parse(again.plan.base.answerText) as { transitions: Json[] };
    expect(transitions.find((one) => one.toSnapshotId === 'p3')?.durationSeconds).toBe(2.4);
  });
});
