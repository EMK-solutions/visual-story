// @vitest-environment node
import { DRAFT_SCENES, frameDifferences, type Project } from '@visual-flow/story-core';
import { describe, expect, it } from 'vitest';
import { newStoryboard, newVersionSchema, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { versionKind } from '@/lib/version-kind';
import { runSettings, storyboardPrompt, type StoryboardPrompt } from '../storyboard-run';
import { checkScenesAnswer } from '../storyboard-scenes-check';
import { newScenesVersionOf, planScenes, scenesMessages, scenesText, type ScenesPlan } from '../storyboard-scenes-run';
import type { StoryLayout } from '@/lib/story-format';
import { checkV3Value } from '../v3-story';

/** Single scenes of an animated draft made again, the others kept (DN5, AC-DN-11 to AC-DN-13), with invented answers. */

type Json = Record<string, unknown>;
const NOW = new Date('2026-12-25T10:00:00.000Z');
const { base, changes, segments: SIX } = DRAFT_SCENES;
const TEXTS = base.segments.map(({ text }) => text);
const ANSWER = JSON.stringify(base.answer);
const PROJECT = checkV3Value(base.answer, base.segments, 'v3-story', { requirePanelTypes: false }).project as Project;
const CHANGES = JSON.stringify(changes);
const PROMPT: StoryboardPrompt = { system: 'The guide.', user: 'The script.', version: 'g-1' };
const WAREHOUSE: StoryboardScene = { id: 'scene-a', title: 'In the warehouse', shows: '', speech: `${TEXTS[0]} ${TEXTS[1]}` };
const HALL: StoryboardScene = { id: 'scene-h', title: 'At the sorting hall', shows: '', speech: `${SIX[2]?.text} ${SIX[3]?.text}` };
const ROAD: StoryboardScene = { id: 'scene-b', title: 'On the road', shows: '', speech: `${TEXTS[2]} ${TEXTS[3]}` };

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
  scenes: [
    { sceneId: 'scene-a', title: WAREHOUSE.title, shows: '', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: 'scene-b', title: ROAD.title, shows: '', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
};

function docOf(over: Partial<StoryboardDoc> = {}): StoryboardDoc {
  return { ...newStoryboard('parcel-1a2b3c', 'Parcel', NOW), scenes: [WAREHOUSE, HALL, ROAD], versions: [VERSION], currentVersionId: 'v1', ...over };
}
function resultOf(doc = docOf(), sceneIds = ['scene-h'], answer: string | null = ANSWER, version = VERSION, project: Project | null = PROJECT) {
  const made = runSettings(doc);
  if (!made.ok) throw new Error(made.error);
  return planScenes(doc, made.settings, sceneIds, 'v1', { version, answer, project });
}
function planOf(...args: Parameters<typeof resultOf>): ScenesPlan {
  const planned = resultOf(...args);
  if (!planned.ok || planned.kind !== 'scenes') throw new Error(planned.ok ? planned.kind : planned.error);
  return planned.plan;
}
function builtOf(plan: ScenesPlan, answer = CHANGES) {
  const { value, faults } = checkScenesAnswer(plan, answer);
  if (value === null) throw new Error(faults.join(' '));
  return { value, faults };
}
const listIn = (value: unknown, field: string): Json[] => (value as Record<string, Json[]>)[field] ?? [];
const moveInto = (value: unknown, frame: string) => listIn(value, 'transitions').find((move) => move.toSnapshotId === frame);

describe('a run of scenes on an animated draft', () => {
  it('keeps every frame and move of the other scenes, but the move into the joint (AC-DN-11)', () => {
    const plan = planOf();
    const { value, faults } = builtOf(plan);
    expect(faults).toEqual([]);
    const whole = JSON.parse(value.answerText) as Json;
    if (value.project === null || value.sheet === null) throw new Error('It assembles.');
    const after = { project: value.project, sheet: value.sheet };
    const changed = ['p1', 'p2', 'p3', 'p4'].map((frame) => frameDifferences(plan.sceneRun.held, after, frame, { moves: true }).filter(({ kind }) => kind !== 'hint').map(({ kind }) => kind));
    expect(changed).toEqual([[], [], ['move'], []]);
    for (const frame of ['p2', 'p4']) expect(moveInto(whole, frame)).toEqual(moveInto(base.answer, frame));
    expect(moveInto(whole, 'p3')).toMatchObject({ fromSnapshotId: 'h2', durationSeconds: 1.8 });
  });

  it('is an animated draft again, which names what it kept (AC-DN-12)', () => {
    const plan = planOf();
    const { value } = builtOf(plan);
    const made = newScenesVersionOf({ plan, prompt: PROMPT, built: { value, round: 1, answer: CHANGES }, attempts: [{ seconds: 1, answerChars: 1, faults: [] }], provider: 'openai', model: 'gpt-6.2-sol', isAgent: false, costUsd: 0.01, seconds: 1, at: NOW.toISOString() });
    newVersionSchema.parse(made);
    expect(made).toMatchObject({ mode: 'scenes', basedOn: 'v1', input: { format: 'v3' }, kept: { scenes: ['warehouse', 'delivery'] } });
    expect(versionKind(made)).toBe('animated');
    expect(plan.sceneRun.fixed.frames).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('refuses before anything is paid a scene that shows a picture of one that goes (AC-DN-13)', () => {
    const scenes = listIn(base.answer, 'scenes').map((scene) => (scene.id === 'delivery' ? { ...scene, beats: listIn(scene, 'beats').map((beat) => (beat.snapshotId === 'p4' ? { ...beat, snapshotId: 'p2' } : beat)) } : scene));
    const answer = { ...base.answer, scenes, snapshots: listIn(base.answer, 'snapshots').filter(({ id }) => id !== 'p4'), transitions: [...listIn(base.answer, 'transitions').slice(0, 2), { ...listIn(base.answer, 'transitions')[2], toSnapshotId: 'p2' }] };
    const project = checkV3Value(answer, base.segments, 'v3-story', { requirePanelTypes: false }).project;
    const planned = resultOf(docOf({ scenes: [WAREHOUSE, ROAD] }), ['scene-a'], JSON.stringify(answer), VERSION, project);
    expect(planned).toMatchObject({ ok: false, status: 400, error: expect.stringMatching(/^Scene 2 .*shows a picture of a scene that is made again or left out\./) });
  });

  it('sends the faults of an answer that changes a kept picture', () => {
    const green = { ...changes, elements: [...listIn(changes, 'elements'), { ...listIn(base.answer, 'elements').find(({ id }) => id === 'parcel'), tone: 'positive' }] };
    expect(checkScenesAnswer(planOf(), JSON.stringify(green)).faults.join()).toContain('is fixed');
  });

  it('sends a crossing in the new move into a joint, which the plain move of code would have too', () => {
    // The third scene has the parcel on the other side: any move into it from the first one crosses.
    const crossed = { ...changes, snapshots: listIn(changes, 'snapshots').map((frame) => (frame.id === 'h2' ? { ...frame, contents: { main: { arrange: 'row', ids: ['house', 'parcel'] } } } : frame)) };
    const { value, faults } = builtOf(planOf(), JSON.stringify(crossed));
    expect(faults.join()).toMatch(/Motion: .*crossing/);
    expect(value.keptFaults).toEqual([]);
  });

  it('keeps a scene that opens one by one when the scene before it goes', () => {
    const snapshots = listIn(base.answer, 'snapshots').map((frame) => (frame.id === 'p3' ? { ...frame, reveal: 'one by one', contents: { main: { arrange: 'row', ids: ['parcel', 'house', 'on-time'] } } } : frame));
    const scenes = listIn(base.answer, 'scenes').map((scene) => (scene.id === 'delivery' ? { ...scene, beats: [{ id: 'b3', snapshotId: 'p3', speechSegmentId: 's3', moreSegmentIds: ['s4'] }] } : scene));
    const answer = { ...base.answer, snapshots: snapshots.filter(({ id }) => id !== 'p4'), scenes, transitions: listIn(base.answer, 'transitions').slice(0, 2) };
    const { project, faults } = checkV3Value(answer, base.segments, 'v3-story', { requirePanelTypes: false });
    if (project === null) throw new Error(faults.join(' '));
    expect(resultOf(docOf({ scenes: [WAREHOUSE, ROAD] }), ['scene-a'], JSON.stringify(answer), VERSION, project)).toMatchObject({ ok: true, kind: 'scenes' });
  });

  it('makes an animated draft of the ticked scenes when nothing can be kept', () => {
    const wide = docOf();
    const tall: StoryLayout = { shape: '9:16', scenes: [{ first: 1, last: 4, staging: { kind: 'content' } }] };
    const cases = [resultOf(wide, ['scene-a', 'scene-h', 'scene-b']), resultOf(wide, ['scene-h'], ANSWER, { ...VERSION, input: { ...VERSION.input, layout: tall } })];
    for (const planned of cases) expect(planned).toMatchObject({ ok: true, kind: 'create', run: { mode: 'animated' } });
  });

  it('refuses a draft that cannot be read, in the words of a draft', () => {
    const error = 'Version v1 can no longer be read as an animated draft, so it cannot be updated.';
    expect(resultOf(docOf(), ['scene-h'], 'Sorry.')).toEqual({ ok: false, status: 400, error });
    expect(resultOf(docOf(), ['scene-h'], ANSWER, VERSION, null)).toEqual({ ok: false, status: 400, error });
  });

  it('asks with the guide of a draft and in its words', async () => {
    const plan = planOf();
    expect(plan.run.mode).toBe('animated');
    const messages = scenesMessages(plan, await storyboardPrompt(plan.run));
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(scenesText(plan)).toContain('Make the pictures and the moves for these');
    expect(scenesText(plan)).not.toMatch(/hint|storyboard/i);
    expect(JSON.parse(messages[2]?.content ?? '')).toHaveProperty('transitions');
  });
});
