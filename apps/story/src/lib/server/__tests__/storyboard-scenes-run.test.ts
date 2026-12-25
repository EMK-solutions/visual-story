import { describe, expect, it } from 'vitest';
import { assembleKeyFrames, frameDifferences, KEY_FRAMES_FIXTURES, KEY_FRAMES_SCENES_FIXTURE, sceneRunRetryNote, stagingOf, THEME_PRESETS, VERTICAL_FRAME, withFont, withThemePreset, type Project, type Staging } from '@visual-flow/story-core';
import type { StoryLayout, StoryShape } from '@/lib/story-format';
import { newStoryboard, newVersionSchema, type NewVersion, type StoryboardDoc, type StoryboardScene, type StoryboardVersion } from '@/lib/storyboard-doc';
import { NOTHING_TO_DRAW, runFromDoc, runSettings, storyboardPrompt, type StoryboardPrompt, type StoryboardRun } from '../storyboard-run';
import { checkScenesAnswer, type ScenesResult } from '../storyboard-scenes-check';
import { newLookVersion } from '../storyboard-look';
import { newScenesVersionOf, planScenes, scenesMessages, scenesText, type ScenesPlan, type ScenesPlanResult } from '../storyboard-scenes-run';
import { updateRetryNote } from '../storyboard-update';

type Json = Record<string, unknown>;
type Base = { version: StoryboardVersion; answer: string | null; project?: Project | null };

const NOW = new Date('2026-12-22T10:00:00.000Z');
const { parcel } = KEY_FRAMES_FIXTURES;
const TEXTS = parcel.segments.map(({ text }) => text);
const PARCEL = JSON.stringify(parcel.answer);
const { changes, answer: MERGED, segments: NEW_SEGMENTS } = KEY_FRAMES_SCENES_FIXTURE;
const CHANGES = JSON.stringify(changes);
const PROMPT: StoryboardPrompt = { system: 'The guide.', user: 'The script.', version: 'g-1' };

const WAREHOUSE: StoryboardScene = { id: 'scene-a', title: 'In the warehouse', shows: 'Where an order starts.', speech: `${TEXTS[0]} ${TEXTS[1]}` };
const HALL: StoryboardScene = { id: 'scene-h', title: 'At the sorting hall', shows: 'The parcel is sorted and loaded onto a van.', speech: `${NEW_SEGMENTS[2]?.text} ${NEW_SEGMENTS[3]?.text}` };
const ROAD: StoryboardScene = { id: 'scene-b', title: 'On the road', shows: 'The parcel travels.', speech: `${TEXTS[2]} ${TEXTS[3]}` };
const SCENES = [WAREHOUSE, HALL, ROAD];
const ALL = SCENES.map(({ id }) => id);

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
  scenes: [
    { sceneId: 'scene-a', title: 'In the warehouse', shows: 'Where an order starts.', first: 1, last: 2, answerSceneId: 'warehouse' },
    { sceneId: 'scene-b', title: 'On the road', shows: 'The parcel travels.', first: 3, last: 4, answerSceneId: 'delivery' },
  ],
  ...over,
});
const BASE: Base = { version: versionOf(), answer: PARCEL };

function docOf(over: Partial<StoryboardDoc> = {}, themeId: StoryboardDoc['settings']['themeId'] = 'daylight'): StoryboardDoc {
  const doc = newStoryboard('parcel-1a2b3c', 'Parcel', NOW);
  return { ...doc, settings: { ...doc.settings, themeId }, scenes: SCENES, versions: [BASE.version], currentVersionId: 'v1', ...over };
}

function resultOf(doc: StoryboardDoc, sceneIds: string[], basedOn: string | null = 'v1', base: Base | null = BASE): ScenesPlanResult {
  const made = runSettings(doc);
  if (!made.ok) throw new Error(made.error);
  return planScenes(doc, made.settings, sceneIds, basedOn, basedOn === null || base === null ? null : { project: null, ...base });
}
function planOf(doc = docOf(), sceneIds = ['scene-h'], base = BASE): ScenesPlan {
  const planned = resultOf(doc, sceneIds, base.version.id, base);
  if (!planned.ok || planned.kind !== 'scenes') throw new Error(planned.ok ? planned.kind : planned.error);
  return planned.plan;
}
function createOf(doc: StoryboardDoc, sceneIds: string[], basedOn: string | null = null): StoryboardRun {
  const planned = resultOf(doc, sceneIds, basedOn);
  if (!planned.ok || planned.kind !== 'create') throw new Error(planned.ok ? planned.kind : planned.error);
  return planned.run;
}

function valueOf(plan: ScenesPlan, answer = CHANGES): ScenesResult {
  const { value, faults } = checkScenesAnswer(plan, answer);
  if (value === null) throw new Error(`Nothing was built: ${faults.join(' ')}`);
  return value;
}
const versionFrom = (plan: ScenesPlan, value: ScenesResult, faults: string[] = []): NewVersion =>
  newScenesVersionOf({
    plan,
    prompt: PROMPT,
    built: { value, round: 1, answer: CHANGES },
    attempts: [{ seconds: 1, answerChars: 1, faults }],
    provider: 'openai',
    model: 'gpt-6.2-sol',
    isAgent: false,
    costUsd: 0.01,
    seconds: 1,
    at: NOW.toISOString(),
  });

const entries = (value: unknown): Json[] => value as Json[];
/** The entries with one of them changed. */
const withEntry = (list: unknown, id: string, change: Json): Json[] => entries(list).map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
const icon = (name: string): Json => ({ content: { kind: 'icon', icon: `lucide:${name}`, shape: 'circle' } });

describe('what a run of scenes refuses', () => {
  const long = (id: string, count: number): StoryboardScene => ({ id, title: id, shows: '', speech: Array.from({ length: count }, (_, index) => `Sentence number ${index} of it.`).join(' ') });
  const TOO_MUCH = 'Too much for one run: at most 12 scenes and 80 speech segments of up to 600 characters. Tick fewer scenes.';
  const UNREADABLE = 'Version v1 can no longer be read as a storyboard, so it cannot be updated.';
  const thirteen = Array.from({ length: 13 }, (_, index): StoryboardScene => ({ id: `scene-n${index}`, title: '', shows: '', speech: 'Words.' }));
  const renamed = versionOf().scenes?.map((scene) => ({ ...scene, answerSceneId: `${scene.answerSceneId}-x` }));

  it.each<[string, Partial<StoryboardDoc>, string[], string | null, Base | null, number, string | RegExp]>([
    ['a scene that is gone, before anything else', { scenes: [{ ...HALL, speech: '' }] }, ['scene-h', 'scene-x'], null, null, 400, 'One of the scenes is not in the script any more. Reload the page.'],
    ['a ticked scene without words', { scenes: [WAREHOUSE, { ...HALL, speech: ' ' }] }, ['scene-h'], null, null, 400, /^The scene "At the sorting hall" has no words to speak/],
    ['a line that starts with >', { scenes: [WAREHOUSE, { ...HALL, speech: 'Words.\n> Not spoken' }] }, ['scene-h'], 'v1', BASE, 400, /"> Not spoken" starts with # or >/],
    ['13 scenes', { scenes: [WAREHOUSE, ...thirteen] }, thirteen.map(({ id }) => id), 'v1', null, 400, TOO_MUCH],
    ['81 segments', { scenes: [WAREHOUSE, long('scene-l', 81)] }, ['scene-l'], 'v1', null, 400, TOO_MUCH],
    ['no base although there are key frames', {}, ['scene-h'], null, null, 400, 'This storyboard has key frames by now. Reload the page.'],
    ['a version that is not there', {}, ['scene-h'], 'v9', null, 404, 'No such version.'],
    ['an answer that does not read', {}, ['scene-h'], 'v1', { ...BASE, answer: 'Sorry.' }, 400, UNREADABLE],
    ['a base without an answer', {}, ['scene-h'], 'v1', { ...BASE, answer: null }, 400, UNREADABLE],
    ['scenes that are not in the answer', {}, ['scene-h'], 'v1', { ...BASE, version: versionOf({ scenes: renamed }) }, 400, UNREADABLE],
  ])('refuses %s', (_, over, sceneIds, basedOn, base, status, error) => {
    const planned = resultOf(docOf(over), sceneIds, basedOn, base);
    expect(planned).toEqual({ ok: false, status, error: typeof error === 'string' ? error : expect.stringMatching(error) });
  });

  it('refuses a story larger than a storyboard may be', () => {
    const more = Array.from({ length: 197 }, (_, index) => `More ${index}.`);
    const scenes = versionOf().scenes?.map((scene) => (scene.first === 3 ? { ...scene, last: 201 } : scene));
    const version = versionOf({ input: { ...versionOf().input, script: { segments: [...TEXTS, ...more] } }, scenes });
    const planned = resultOf(docOf({ versions: [version] }), ['scene-h'], 'v1', { version, answer: PARCEL });
    expect(planned).toEqual({ ok: false, status: 400, error: 'The story would have 203 speech segments; a storyboard holds at most 200.' });
  });

  describe('a kept scene that cannot stay exactly', () => {
    const stat = (id: string, value: number): Json => ({ id, tone: 'primary', content: { kind: 'stat', value, label: 'Orders', sizedBy: 'box' } });
    const main = (ids: string[]): Json => ({ main: { arrange: 'row', ids } });
    /** `few` stands beside the widest number in the first scene, and beside a short one in the second: numbers share one width. */
    const numbers = (): string => {
      const snapshots = entries(parcel.answer.snapshots).map((frame) => {
        if (frame.id === 'p2') return { ...frame, contents: main(['warehouse', 'parcel', 'few', 'wide']) };
        const { states: _states, ...rest } = frame;
        return frame.id === 'p4' ? { ...rest, contents: main(['parcel', 'few', 'short']) } : frame;
      });
      return JSON.stringify({ ...parcel.answer, elements: [...entries(parcel.answer.elements), stat('few', 7), stat('wide', 123456789), stat('short', 12)], snapshots });
    };
    const base = { ...BASE, answer: numbers() };
    const drift = { ok: false, status: 400, error: 'Scene 3 "On the road" takes parts of its picture from the scene before it, which is no longer the same. Tick it too.' };

    it('is named with its number and title in the script', () => {
      expect(resultOf(docOf(), ['scene-a', 'scene-h'], 'v1', base)).toEqual(drift);
      expect(resultOf(docOf({ scenes: [HALL, { ...HALL, id: 'scene-i', speech: 'More words.' }, ROAD] }), ['scene-h', 'scene-i'], 'v1', base)).toEqual(drift);
    });

    it('names another way out when it has no words and cannot be ticked', () => {
      const silent = docOf({ scenes: [WAREHOUSE, HALL, { ...ROAD, speech: '' }] });
      expect(resultOf(silent, ['scene-a', 'scene-h'], 'v1', base)).toEqual({ ...drift, error: drift.error.replace('Tick it too.', 'Give it words, or untick the scene before it.') });
    });

    it('is no reason when it is ticked too, or when the scene it builds on stays', () => {
      expect(resultOf(docOf(), ALL, 'v1', base)).toMatchObject({ ok: true, kind: 'create' });
      expect(resultOf(docOf(), ['scene-h'], 'v1', base)).toMatchObject({ ok: true, kind: 'scenes' });
    });
  });
});

describe('what is made, kept and left out', () => {
  const rows = (plan: ScenesPlan) => plan.scenes.map(({ sceneId, first, last, answerSceneId }) => [sceneId, first, last, answerSceneId]);

  it('adds a scene in the middle', () => {
    const plan = planOf();
    expect(rows(plan)).toEqual([
      ['scene-a', 1, 2, 'warehouse'],
      ['scene-h', 3, 4, 'scene-1'],
      ['scene-b', 5, 6, 'delivery'],
    ]);
    expect(plan.run.segments).toEqual(NEW_SEGMENTS.map(({ text }) => text));
    expect(plan.run).toMatchObject({ mode: 'key-frames', theme: 'daylight', font: 'inter' });
    expect(plan.sceneRun.scenes).toEqual(KEY_FRAMES_SCENES_FIXTURE.run);
    expect(plan.request.leftOut).toEqual([]);
    expect(plan.baseFaults).toEqual([]);
  });

  it('makes a changed scene that is ticked and names one without key frames', () => {
    const plan = planOf(docOf({ scenes: [WAREHOUSE, HALL, { ...ROAD, speech: 'Quite other words.' }] }), ['scene-b']);
    expect(rows(plan)).toEqual([
      ['scene-a', 1, 2, 'warehouse'],
      ['scene-b', 3, 3, 'scene-1'],
    ]);
    expect(plan.run.segments).toEqual([TEXTS[0], TEXTS[1], 'Quite other words.']);
    expect(plan.request.leftOut).toEqual([{ title: 'At the sorting hall', after: 1 }]);
    expect(scenesText(plan)).toContain('Do not draw them: "At the sorting hall" (after scene 1).');
  });

  it('keeps a changed scene that is not ticked with its old words, title and description, also without words', () => {
    for (const speech of ['Quite other words.', '']) {
      const plan = planOf(docOf({ scenes: [WAREHOUSE, HALL, { ...ROAD, speech, title: 'Renamed', shows: 'Other.' }] }));
      expect(plan.run.segments.slice(4)).toEqual(TEXTS.slice(2));
      expect(plan.run.scenes[2]).toEqual({ title: 'On the road', description: 'The parcel travels.', first: 5, last: 6 });
      expect(plan.scenes[2]).toMatchObject({ sceneId: 'scene-b', title: 'On the road', shows: 'The parcel travels.' });
    }
  });

  it('lets a deleted scene go and follows the order of the script', () => {
    expect(rows(planOf(docOf({ scenes: [ROAD, HALL] })))).toEqual([
      ['scene-b', 1, 2, 'delivery'],
      ['scene-h', 3, 4, 'scene-1'],
    ]);
  });

  it('names a blank title by its place in the script', () => {
    const plan = planOf(docOf({ scenes: [WAREHOUSE, { ...ROAD, title: ' ' }, { ...HALL, title: '' }] }));
    expect(plan.scenes.map(({ title }) => title)).toEqual(['In the warehouse', 'On the road', 'Scene 3']);
  });

  it('is an ordinary run when nothing is kept', () => {
    const run = createOf(docOf(), ['scene-a', 'scene-b'], 'v1');
    expect(run).toMatchObject({ mode: 'key-frames', theme: 'daylight', leftOut: [{ title: 'At the sorting hall', after: 1 }], sceneIds: ['scene-a', 'scene-b'] });
  });

  it('is an ordinary run also on a base that does not read, when every scene with words is ticked', () => {
    const broken = { ...BASE, answer: null };
    expect(resultOf(docOf(), ALL, 'v1', broken)).toMatchObject({ ok: true, kind: 'create' });
    const silent = docOf({ scenes: [WAREHOUSE, HALL, { ...ROAD, speech: '' }] });
    expect(resultOf(silent, ['scene-a', 'scene-h'], 'v1', broken)).toMatchObject({ ok: true, kind: 'create' });
    expect(resultOf(silent, ['scene-a', 'scene-h'], 'v1')).toMatchObject({ ok: true, kind: 'scenes' });
  });

  it('numbers a kept scene without a title by its new place', () => {
    const version = versionOf({ scenes: versionOf().scenes?.map((scene, index) => (index === 1 ? { ...scene, title: 'Scene 2' } : scene)) });
    const plan = planOf(docOf({ scenes: [WAREHOUSE, { ...HALL, title: '' }, { ...ROAD, title: '' }] }), ['scene-h'], { version, answer: PARCEL });
    expect(plan.scenes.map(({ title }) => title)).toEqual(['In the warehouse', 'Scene 2', 'Scene 3']);
    expect(plan.run.scenes.map(({ title }) => title)).toEqual(['In the warehouse', 'Scene 2', 'Scene 3']);
  });

  it('works on an old base that does not name its scenes', () => {
    const { scenes: _scenes, ...old } = versionOf();
    const plan = planOf(docOf({ versions: [old] }), ['scene-h'], { version: old, answer: PARCEL });
    expect(rows(plan)).toEqual(rows(planOf()));
    expect(versionFrom(plan, valueOf(plan)).kept?.scenes).toEqual(['warehouse', 'delivery']);
  });

  it('sends the carried-out notes on the story', () => {
    const update = {
      notes: [{ id: 'n-1', scope: 'story' as const, versionId: 'v1', text: 'Calmer', at: NOW.toISOString() }],
      fixed: { frames: [], approved: [], keyVisuals: [] },
      notApplied: [],
    };
    const version = versionOf({ id: 'v2', mode: 'update', basedOn: 'v1', update });
    const plan = planOf(docOf({ versions: [versionOf(), version] }), ['scene-h'], { version, answer: PARCEL });
    expect(plan.request.storyNotes).toEqual(['Calmer']);
    expect(scenesText(plan)).toContain('- Calmer');
  });
});

describe('the first run', () => {
  const first = { versions: [], currentVersionId: null };

  it('names the scenes that are not ticked', async () => {
    const run = createOf(docOf({ ...first, scenes: SCENES.map((scene) => ({ ...scene, title: '' })) }), ['scene-h']);
    expect(run.scenes.map(({ title }) => title)).toEqual(['Scene 2']);
    const { user } = await storyboardPrompt(run);
    expect(user).toMatch(/\n\nThe author has more scenes, which get their key frames later\. Do not draw them: "Scene 1" \(before scene 1\), "Scene 3" \(after scene 1\)\.$/);
    expect(user).not.toContain(TEXTS[0]);
  });

  it('is with every scene ticked exactly the run of the whole document', async () => {
    const doc = docOf(first);
    const today = runFromDoc(doc, 'key-frames');
    if (!today.ok) throw new Error(today.error);
    const run = createOf(doc, ['scene-b', 'scene-a', 'scene-h']);
    expect(run).toEqual(today.run);
    expect('leftOut' in run).toBe(false);
    expect(await storyboardPrompt(run)).toEqual(await storyboardPrompt(today.run));
  });

  it('is also the run on an animated draft, updated ones too: none of its pictures is kept as a key frame', () => {
    const input = { ...versionOf().input, format: 'v3' as const };
    const doc = docOf();
    for (const draft of [versionOf({ mode: 'animated', input }), versionOf({ mode: 'update', input })]) {
      const planned = resultOf(doc, ['scene-h'], 'v1', { ...BASE, version: draft });
      if (!planned.ok || planned.kind !== 'create') throw new Error('Not a run that keeps nothing.');
      expect(planned.run.sceneIds).toEqual(['scene-h']);
      expect(planned.run.segments).toEqual([NEW_SEGMENTS[2]?.text, NEW_SEGMENTS[3]?.text]);
    }
  });

  it('is also the run after animated drafts only', () => {
    expect(createOf(docOf({ versions: [versionOf({ mode: 'animated', input: { ...versionOf().input, format: 'v3' } })] }), ['scene-a']).sceneIds).toEqual(['scene-a']);
  });
});

describe('the messages', () => {
  it('hold the script of the whole story, the kept scenes as the own turn of the model, and the request', async () => {
    const plan = planOf();
    const prompt = await storyboardPrompt(plan.run);
    const messages = scenesMessages(plan, prompt);
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    for (const { text } of NEW_SEGMENTS) expect(prompt.user).toContain(text);
    expect(prompt.user).not.toContain('The author has more scenes');
    expect(JSON.parse(messages[2]?.content ?? '')).toEqual(plan.sceneRun.answer);
    expect(messages[3]?.content).toBe(scenesText(plan));
  });

  it('ask again after faults as an update does, for "hints" in place of "notApplied"', () => {
    const faults = ['One.', 'Two.'];
    expect(sceneRunRetryNote(faults)).toBe(updateRetryNote(faults).replace('"notApplied"', '"hints"'));
  });
});

describe('checkScenesAnswer', () => {
  it("builds the fixture's changes without faults, as the whole storyboard", () => {
    const { value, faults } = checkScenesAnswer(planOf(), CHANGES);
    expect(faults).toEqual([]);
    expect(JSON.parse(value?.answerText ?? '')).toEqual(MERGED);
    expect(value?.sheet?.rows.map(({ snapshotId }) => snapshotId)).toEqual(['p1', 'p2', 'h1', 'h2', 'p3', 'p4']);
    expect(value?.project.theme?.background).toBe('#f8fafc');
    expect(value?.keptFaults).toEqual([]);
  });

  it.each([
    ['no JSON', 'Sorry.', /not valid JSON/],
    ['a list', '[]', /./],
    ['nothing made', '{}', /^Scene 2 "At the sorting hall" is missing/],
  ])('builds nothing from %s', (_, answer, fault) => {
    const { value, faults } = checkScenesAnswer(planOf(), answer);
    expect(value).toBeNull();
    expect(faults[0]).toMatch(fault);
  });

  it('builds nothing when a kept key frame changed, and says why', () => {
    const p2 = entries(parcel.answer.snapshots)[1] as Json;
    const broken = { ...changes, snapshots: [...entries(changes.snapshots), { ...p2, contents: { main: { arrange: 'row', ids: ['parcel'] } } }] };
    const { value, faults } = checkScenesAnswer(planOf(), JSON.stringify(broken));
    expect(value).toBeNull();
    expect(faults.join('\n')).toMatch(/Key frame "p2" \(1\.2\) is fixed .*but changed: .*"warehouse" is no longer in it/);
  });

  it('gives a kept key frame the hint the model left out', () => {
    const { hints: _hints, ...without } = changes;
    const { value, faults } = checkScenesAnswer(planOf(), JSON.stringify(without));
    expect(faults).toEqual([]);
    const p3 = entries((JSON.parse(value?.answerText ?? '') as Json).snapshots).find(({ id }) => id === 'p3');
    expect(p3?.hint).toMatchObject({ moves: expect.any(Array), text: expect.any(String) });
  });

  describe('faults the base has', () => {
    const base = { ...BASE, answer: JSON.stringify({ ...parcel.answer, elements: withEntry(parcel.answer.elements, 'house', icon('no-such-icon')) }) };

    it('are counted and not sent back', () => {
      const plan = planOf(docOf(), ['scene-h'], base);
      expect(plan.baseFaults).toHaveLength(1);
      const { value, faults } = checkScenesAnswer(plan, CHANGES);
      expect(faults).toEqual([]);
      expect(value?.keptFaults).toEqual(plan.baseFaults);
      expect(versionFrom(plan, value as ScenesResult, ['A fault of the last answer.']).input.run?.faults).toBe(2);
    });

    it('are known by their segments in the new story, not in the base', () => {
      const scenes = entries(parcel.answer.scenes).map((scene) => {
        const [first, last] = entries(scene.beats);
        return scene.id === 'delivery' ? { ...scene, beats: [first, { ...last, speechSegmentId: 's5' }] } : scene;
      });
      const version = versionOf({
        input: { ...versionOf().input, script: { segments: [...TEXTS.slice(0, 3), 'Nobody shows this.', TEXTS[3] as string] } },
        scenes: versionOf().scenes?.map((scene) => (scene.first === 3 ? { ...scene, last: 5 } : scene)),
      });
      const plan = planOf(docOf({ versions: [version] }), ['scene-h'], { version, answer: JSON.stringify({ ...parcel.answer, scenes }) });
      expect(plan.baseFaults).toEqual([expect.stringMatching(/no beat speaks: s6/)]);
      const { value, faults } = checkScenesAnswer(plan, CHANGES);
      expect(faults).toEqual([]);
      expect(value?.keptFaults).toEqual(plan.baseFaults);
    });

    it('of an element that went do not hide the same fault of the model', () => {
      const gone = { ...BASE, answer: JSON.stringify({ ...parcel.answer, elements: withEntry(parcel.answer.elements, 'warehouse', icon('no-such-icon')) }) };
      const doc = docOf({ scenes: [{ ...WAREHOUSE, speech: 'Other words now.' }, ROAD] });
      const plan = planOf(doc, ['scene-a'], gone);
      expect(plan.baseFaults).toEqual([]);
      const made = {
        elements: [{ id: 'warehouse', tone: 'primary', ...icon('no-such-icon') }],
        snapshots: [{ id: 'n1', title: 'The warehouse', areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { arrange: 'row', ids: ['parcel', 'warehouse'] } } }],
        scenes: [{ id: 'scene-1', title: 'In the warehouse', beats: [{ id: 'n1', snapshotId: 'n1', speechSegmentId: 's1' }] }],
        hints: { p3: { moves: ['move'], text: 'On it goes.', keeps: ['parcel'] } },
      };
      const { value, faults } = checkScenesAnswer(plan, JSON.stringify(made));
      expect(faults).toEqual([expect.stringContaining('Element "warehouse": "lucide:no-such-icon"')]);
      expect(value?.keptFaults).toEqual([]);
    });

    /** Lines of one fault list sent to a model. */
    const MAX_SENT = 30;
    it('never fill the list of what is sent: more of them than fit hide nothing', () => {
      const many = Array.from({ length: 40 }, (_, index) => ({ id: `text-${index}`, content: { kind: 'text', text: `Words number ${index} are here`, style: 'body' } }));
      const box = (index: number): Json => ({ x: 20 + index, y: 20, width: 700, height: 60, opacity: 1 });
      const snapshots = entries(parcel.answer.snapshots).map((frame) => (frame.id === 'p4' ? { ...frame, states: { ...(frame.states as Json), ...Object.fromEntries(many.map(({ id }, index) => [id, box(index)])) } } : frame));
      const crowded = { ...BASE, answer: JSON.stringify({ ...parcel.answer, elements: [...entries(parcel.answer.elements), ...many], snapshots }) };
      const plan = planOf(docOf(), ['scene-h'], crowded);
      expect(plan.baseFaults.length).toBeGreaterThan(MAX_SENT);
      expect(plan.baseFaults.join()).not.toContain('more faults');
      expect(checkScenesAnswer(plan, CHANGES).faults).toEqual([]);
      const worse = { ...changes, elements: withEntry(changes.elements, 'van', icon('nothing-like-it')) };
      expect(checkScenesAnswer(plan, JSON.stringify(worse)).faults).toEqual([expect.stringContaining('nothing-like-it')]);
    });

    it('do not hide a fault the model makes', () => {
      const worse = { ...changes, elements: withEntry(changes.elements, 'van', icon('nothing-like-it')) };
      expect(checkScenesAnswer(planOf(docOf(), ['scene-h'], base), JSON.stringify(worse)).faults.join()).toContain('nothing-like-it');
    });
  });
});

describe('the theme', () => {
  const own = { ...BASE, answer: JSON.stringify({ ...parcel.answer, palette: { primary: '#114488' } }) };
  const drawnIn = (preset: string): StoryboardVersion => versionOf({ input: { ...versionOf().input, guide: { core: 'c', version: 'g', params: [{ name: 'theme', preset }], notes: [] } } });

  it('is the preset, else the one the base was drawn in, also when its answer has a palette, else none', () => {
    expect(planOf(docOf({}, 'forest'), ['scene-h'], own).run).toMatchObject({ theme: 'forest', guide: { theme: 'forest' } });
    expect(planOf(docOf({}, 'model'), ['scene-h'], { ...own, version: drawnIn('ocean') }).run.theme).toBe('ocean');
    const kept = planOf(docOf({}, 'model'), ['scene-h'], own).run;
    expect(kept.theme).toBeNull();
    expect('theme' in kept.guide).toBe(false);
    expect(planOf(docOf({}, 'model'), ['scene-h'], { ...BASE, version: drawnIn('ocean') }).run).toMatchObject({ theme: 'ocean', guide: { theme: 'ocean' } });
  });

  it.each(['forest', 'model'] as const)('keeps the palette of the base in the answer, never one of the model: %s', (themeId) => {
    const paletteOf = (base: Base) => {
      const { value, faults } = checkScenesAnswer(planOf(docOf({}, themeId), ['scene-h'], base), JSON.stringify({ ...changes, palette: { primary: '#aa0000', accent: '#00aa00' } }));
      expect(faults).toEqual([]);
      return (JSON.parse(value?.answerText ?? '') as Json).palette;
    };
    expect(paletteOf(own)).toEqual({ primary: '#114488' });
    expect(paletteOf(BASE)).toBeUndefined();
  });

  it("finds the model's palette again after a new look and a run of scenes", () => {
    const keep = (made: NewVersion, id: string) => {
      const { answer, project, prompt: _prompt, ...rest } = made;
      const version: StoryboardVersion = { ...rest, id, createdAt: NOW.toISOString(), answerFile: `${id}.answer.json`, projectFile: `${id}.project.json`, promptFile: null };
      return { version, answer, project: project as Project };
    };
    const look = (themeId: 'daylight' | 'model', base: Parameters<typeof newLookVersion>[1]): NewVersion => {
      const made = newLookVersion(docOf({}, themeId), base, NOW.toISOString());
      if (!made.ok) throw new Error(made.error);
      return made.version;
    };
    const guide = { core: 'c', version: 'g', params: [], notes: [] };
    const v1 = { ...own, version: versionOf({ input: { ...versionOf().input, guide } }), project: assembleKeyFrames(JSON.parse(own.answer), parcel.segments, 'key-frames').project };
    const v2 = keep(look('daylight', v1), 'v2');
    const plan = planOf(docOf({}, 'model'), ['scene-h'], v2);
    const v3 = keep(versionFrom(plan, valueOf(plan)), 'v3');
    expect(v3.project.theme?.palette).toEqual(THEME_PRESETS.daylight.palette);
    const v4 = look('model', v3);
    expect((v4.project as Project).theme?.palette).toEqual({ primary: '#114488' });
    expect((v4.project as Project).theme?.background).toBeUndefined();
    expect(v4.input.guide?.params.some(({ name }) => name === 'theme')).toBe(false);
  });
});

describe('kept key frames that are drawn otherwise now', () => {
  const now = assembleKeyFrames(parcel.answer, parcel.segments, 'key-frames').project as Project;
  const movedIn = (frameId: string): Project => ({
    ...now,
    story: { ...now.story, snapshots: now.story.snapshots.map((still) => (still.id === frameId ? { ...still, states: Object.fromEntries(Object.entries(still.states).map(([id, state]) => [id, { ...state, x: state.x + 40 }])) } : still)) },
  });

  it('are those the stored project shows in another way', () => {
    expect(planOf(docOf(), ['scene-h'], { ...BASE, project: now }).redrawn).toEqual([]);
    expect(planOf(docOf(), ['scene-h'], { ...BASE, project: movedIn('p3') }).redrawn).toEqual(['p3']);
    expect(planOf(docOf({ scenes: [WAREHOUSE, HALL] }), ['scene-h'], { ...BASE, project: movedIn('p3') }).redrawn).toEqual([]);
  });

  it('are none for a new theme or font only', () => {
    const doc = docOf({}, 'forest');
    const other = { ...doc, settings: { ...doc.settings, font: 'lora' as const } };
    expect(planOf(other, ['scene-h'], { ...BASE, project: withThemePreset(withFont(now, 'inter'), 'ocean') }).redrawn).toEqual([]);
  });
});

describe('layouts', () => {
  const CONTENT: Staging = { kind: 'content' };
  const LEFT: Staging = { kind: 'beside', side: 'left' };
  const SPEAKER: Staging = { kind: 'speaker' };
  const BELOW: Staging = { kind: 'stacked', speaker: 'bottom' };
  /** The base with the layouts of its two scenes. */
  const stagedBase = (warehouse: Staging, delivery: Staging, shape: StoryShape = '16:9'): Base => {
    const layout: StoryLayout = { shape, scenes: [{ first: 1, last: 2, staging: warehouse }, { first: 3, last: 4, staging: delivery }] };
    return { version: versionOf({ input: { ...versionOf().input, layout } }), answer: PARCEL };
  };
  const formatted = (staging: Staging, shape: StoryShape, scenes: StoryboardScene[] = SCENES): StoryboardDoc => {
    const doc = docOf({ scenes });
    return { ...doc, settings: { ...doc.settings, format: { shape, staging } } };
  };
  const kindsOf = (project: Project): Record<string, string> => Object.fromEntries(project.story.snapshots.map((snapshot) => [snapshot.id, stagingOf(snapshot).kind]));
  const differencesOf = (plan: ScenesPlan, { project, sheet }: ScenesResult) => {
    if (sheet === null) throw new Error('No sheet.');
    return plan.sceneRun.fixed.frames.map((id) => frameDifferences(plan.sceneRun.held, { project, sheet }, id, { palette: false }).filter(({ kind }) => kind !== 'hint' && kind !== 'title'));
  };
  /** After the speaker a frame writes everything again, the header too. */
  const withHeader = (frame: Json): Json => ({ ...frame, contents: { ...(frame.contents as Json), header: { ids: ['title'] } } });
  const { hints: _hints, ...withoutHints } = changes;
  const NO_HINTS = JSON.stringify(withoutHints);
  const hintOf = ({ answerText }: ScenesResult, id: string): unknown => entries((JSON.parse(answerText) as Json).snapshots).find((frame) => frame.id === id)?.hint;

  it('are of the script for a ticked scene, which leaves the others the same', () => {
    const plan = planOf(docOf({ scenes: [WAREHOUSE, { ...HALL, staging: LEFT }, ROAD] }));
    expect(plan.run.layout).toEqual({ shape: '16:9', scenes: [{ first: 1, last: 2, staging: CONTENT }, { first: 3, last: 4, staging: LEFT }, { first: 5, last: 6, staging: CONTENT }] });
    const value = valueOf(plan);
    expect(kindsOf(value.project)).toEqual({ p1: 'content', p2: 'content', h1: 'beside', h2: 'beside', p3: 'content', p4: 'content' });
    expect(differencesOf(plan, value)).toEqual([[], [], [], []]);
    expect(versionFrom(plan, value).input.layout).toEqual(plan.run.layout);
  });

  it('are those of the base for a kept scene, whatever the script and the format say now', () => {
    const doc = formatted(CONTENT, '16:9', [{ ...WAREHOUSE, staging: SPEAKER }, HALL, ROAD]);
    const plan = planOf(doc, ['scene-h'], stagedBase(LEFT, LEFT));
    expect(plan.run.layout?.scenes.map(({ staging }) => staging)).toEqual([LEFT, CONTENT, LEFT]);
    const value = valueOf(plan);
    expect(kindsOf(value.project)).toEqual({ p1: 'beside', p2: 'beside', h1: 'content', h2: 'content', p3: 'beside', p4: 'beside' });
    expect(differencesOf(plan, value)).toEqual([[], [], [], []]);
  });

  it('never stand in the kept storyboard that is sent', () => {
    const written = JSON.stringify({ ...parcel.answer, snapshots: entries(parcel.answer.snapshots).map((frame) => ({ ...frame, staging: LEFT })) });
    const plan = planOf(formatted(LEFT, '16:9'), ['scene-h'], { ...stagedBase(LEFT, LEFT), answer: written });
    expect(scenesMessages(plan, PROMPT)[2]?.content).not.toContain('staging');
    expect(scenesText(plan)).toContain('the same layout and camera');
  });

  it('are left out for a plain story', () => {
    expect('layout' in planOf().run).toBe(false);
  });

  it.each<[string, Staging, Staging]>([
    ['before', SPEAKER, CONTENT],
    ['after', CONTENT, SPEAKER],
  ])('keep a scene that the speaker fills %s the new one, with a fade between them', (place, warehouse, delivery) => {
    const headed = { ...parcel.answer, snapshots: entries(parcel.answer.snapshots).map((frame) => (frame.id === 'p3' ? withHeader(frame) : frame)) };
    const base = { ...stagedBase(warehouse, delivery), answer: JSON.stringify(headed) };
    const project = planOf(docOf(), ['scene-h'], base).sceneRun.held.project;
    const plan = planOf(docOf(), ['scene-h'], { ...base, project });
    expect(plan.redrawn).toEqual([]);
    const afterSpeaker = (frame: Json): Json => ({ ...withHeader(frame), hint: { moves: ['fade'], text: 'The speaker gives way to the hall.', keeps: [] } });
    const made = place === 'before' ? { ...withoutHints, snapshots: entries(changes.snapshots).map((frame) => (frame.id === 'h1' ? afterSpeaker(frame) : frame)) } : withoutHints;
    const { value, faults } = checkScenesAnswer(plan, JSON.stringify(made));
    expect(faults).toEqual([]);
    if (value === null) throw new Error('Nothing was built.');
    expect(differencesOf(plan, value)).toEqual([[], [], [], []]);
    if (place === 'after') expect(hintOf(value, 'p3')).toEqual({ moves: ['fade'], text: 'The picture changes to the next scene.', keeps: [] });
  });

  it.each<[string, Json]>([
    ['types', { types: { parcel: 'badge' } }],
    ['areas', { areas: { template: 'header-main' }, contents: { header: { ids: ['title'] }, main: { ids: ['parcel'] } } }],
    ['a pin', { areas: { template: 'header-main' }, contents: { main: { ids: ['parcel'] } }, pin: { ids: ['parcel'], to: 'top-right' } }],
  ])('take %s off a frame that the speaker fills: they are never drawn and hold no kept scene up', (_, stray) => {
    const written = { ...parcel.answer, snapshots: entries(parcel.answer.snapshots).map((frame) => (frame.id === 'p3' ? withHeader(frame) : frame.id === 'p2' ? { id: 'p2', title: frame.title, hint: frame.hint } : frame)) };
    const strayed = { ...written, snapshots: entries(written.snapshots).map((frame) => (frame.id === 'p2' ? { ...frame, ...stray } : frame)) };
    const base = stagedBase(SPEAKER, CONTENT);
    const clean = planOf(docOf(), ['scene-h'], { ...base, answer: JSON.stringify(written) });
    const plan = planOf(docOf(), ['scene-h'], { ...base, answer: JSON.stringify(strayed) });
    expect(plan).toEqual(clean);
  });

  it('allow one new scene that the speaker fills beside kept pictures', () => {
    const plan = planOf(docOf({ scenes: [WAREHOUSE, { ...HALL, staging: SPEAKER }, ROAD] }));
    const answer = {
      snapshots: [{ id: 'h1', title: 'The speaker', hint: { moves: ['fade'], text: 'The speaker takes over.', keeps: [] } }],
      scenes: [{ id: 'scene-1', title: 'At the sorting hall', beats: [{ id: 'h1', snapshotId: 'h1', speechSegmentId: 's3', moreSegmentIds: ['s4'] }] }],
    };
    const { value, faults } = checkScenesAnswer(plan, JSON.stringify(answer));
    expect(faults).toEqual([]);
    expect(kindsOf((value as ScenesResult).project).h1).toBe('speaker');
    expect(hintOf(value as ScenesResult, 'p3')).toMatchObject({ moves: ['fade'], keeps: [] });
  });

  it('refuse a story that the speaker fills whole', () => {
    const doc = docOf({ scenes: SCENES.map((scene) => ({ ...scene, staging: SPEAKER })) });
    expect(resultOf(doc, ['scene-h'], 'v1', stagedBase(SPEAKER, SPEAKER))).toEqual({ ok: false, status: 400, error: NOTHING_TO_DRAW });
  });

  describe('in another shape', () => {
    const tall = formatted(BELOW, '9:16');

    it('keep nothing: an ordinary run of the ticked scenes, the rest left out', () => {
      const planned = resultOf(tall, ['scene-a', 'scene-h']);
      if (!planned.ok || planned.kind !== 'create') throw new Error('Not an ordinary run.');
      expect(planned.run).toMatchObject({ sceneIds: ['scene-a', 'scene-h'], leftOut: [{ title: 'On the road', after: 2 }], layout: { shape: '9:16' } });
      expect(planned.run.layout?.scenes.map(({ staging }) => staging)).toEqual([BELOW, BELOW]);
      expect(resultOf(formatted(CONTENT, '16:9'), ['scene-h'], 'v1', stagedBase(BELOW, BELOW, '9:16'))).toMatchObject({ ok: true, kind: 'create' });
    });

    it('do not need the base to read', () => {
      expect(resultOf(tall, ['scene-h'], 'v1', { ...BASE, answer: 'Sorry.' })).toMatchObject({ ok: true, kind: 'create' });
    });

    it('keep its scenes in the run after it', () => {
      const plan = planOf(tall, ['scene-h'], stagedBase(BELOW, CONTENT, '9:16'));
      expect(plan.sceneRun.held.project.frame).toEqual(VERTICAL_FRAME);
      expect(plan.run.layout?.scenes.map(({ staging }) => staging)).toEqual([BELOW, BELOW, CONTENT]);
      const value = valueOf(plan, NO_HINTS);
      expect(value.project.frame).toEqual(VERTICAL_FRAME);
      expect(differencesOf(plan, value)).toEqual([[], [], [], []]);
    });

    it('make a story of 14 scenes in two runs', () => {
      const scenes = Array.from({ length: 14 }, (_, index): StoryboardScene => ({ id: `scene-n${index}`, title: `Part ${index + 1}`, shows: '', speech: `Sentence number ${index}.` }));
      const ids = scenes.map(({ id }) => id);
      const doc = formatted(BELOW, '9:16', scenes);
      expect(resultOf(doc, ids)).toMatchObject({ ok: false, error: expect.stringMatching(/Tick fewer scenes/) });
      const first = resultOf(doc, ids.slice(0, 12));
      if (!first.ok || first.kind !== 'create') throw new Error('Not an ordinary run.');
      const frames = first.run.scenes.map((_, index) => ({ id: `k${index}`, title: `Part ${index + 1}`, areas: { template: 'main' }, contents: { main: { ids: ['sun'] } }, ...(index === 0 ? {} : { hint: { moves: ['move'], text: 'It stays.', keeps: ['sun'] } }) }));
      const answer = {
        title: 'Parts',
        keyVisuals: [{ id: 'sun', name: 'The sun', role: 'It is always there.', elementId: 'sun' }],
        elements: [{ id: 'sun', tone: 'primary', ...icon('sun') }],
        snapshots: frames,
        scenes: first.run.scenes.map(({ title }, index) => ({ id: `part-${index}`, title, beats: [{ id: `b${index}`, snapshotId: `k${index}`, speechSegmentId: `s${index + 1}` }] })),
      };
      const made = first.run.scenes.map((scene, index) => ({ sceneId: ids[index] ?? null, title: scene.title, shows: '', first: scene.first, last: scene.last, answerSceneId: `part-${index}` }));
      const version = versionOf({ id: 'v2', input: { ...versionOf().input, script: { segments: first.run.segments }, layout: first.run.layout }, scenes: made });
      const plan = planOf({ ...doc, versions: [versionOf(), version] }, ids.slice(12), { version, answer: JSON.stringify(answer) });
      expect(plan.sceneRun.fixed.frames).toHaveLength(12);
      expect(plan.run.layout?.scenes).toHaveLength(14);
      expect(plan.baseFaults).toEqual([]);
    });
  });
});

describe('newScenesVersionOf', () => {
  it('keeps the merged storyboard, what it holds and what it took over', () => {
    const plan = planOf(docOf({ approvals: [{ versionId: 'v1', frameId: 'p1', at: NOW.toISOString() }] }));
    expect(plan.sceneRun.fixed.approved).toEqual(['p1']);
    const version = versionFrom(plan, valueOf(plan));
    expect(version).toMatchObject({ mode: 'scenes', basedOn: 'v1', scenes: plan.scenes, kept: { scenes: ['warehouse', 'delivery'], frames: ['p1', 'p2', 'p3', 'p4'] } });
    expect(JSON.parse(version.answer)).toEqual(MERGED);
    expect(version.input).toMatchObject({ format: 'key-frames', script: { segments: plan.run.segments }, run: { faults: 0 }, note: 'New key frames for 1 scene on v1; kept: 2 scenes, 4 key frames.' });
    expect(version.prompt).toEqual({
      guideVersion: 'g-1',
      system: 'The guide.',
      user: `The script.\n\n--- assistant: the kept scenes of v1 ---\n${JSON.stringify(plan.sceneRun.answer)}\n\n--- user ---\n${scenesText(plan)}`,
    });
    expect(newVersionSchema.safeParse(version).success).toBe(true);
  });

  it('is a base for the next run, whose scene gets an id of its own', () => {
    const plan = planOf();
    const { answer, project: _project, prompt: _prompt, ...rest } = versionFrom(plan, valueOf(plan));
    const version: StoryboardVersion = { ...rest, id: 'v2', createdAt: NOW.toISOString(), answerFile: 'v2.answer.json', projectFile: null, promptFile: null };
    const next = planOf(docOf({ versions: [versionOf(), version] }), ['scene-h'], { version, answer });
    expect(next.scenes.map(({ answerSceneId }) => answerSceneId)).toEqual(['warehouse', 'scene-2', 'delivery']);
  });
});
